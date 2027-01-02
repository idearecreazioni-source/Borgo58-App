import { useEffect, useMemo, useState } from "react";
import { useCategorieRicetta } from "../../lib/useCategorieRicetta";
import { sezioniDelMenu } from "../../lib/calcoli/categorieRicetta";
import { puoAndareInCarta } from "../../lib/calcoli/carta";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import {
  addMenuItem,
  getMenu,
  listIngredientiDelMenu,
  listMenuItemsFull,
  listRicetteIncomplete,
  removeMenuItem,
  setActiveMenu,
  simulaPrezzoIngrediente,
  updateMenuItemPrice,
} from "../../lib/api/menus";
import { listRecipes, listAllRecipeCosts } from "../../lib/api/recipes";
import { SEASONS, foodCostLevel, formatEUR, labelFor } from "../../lib/constants";
import { senzaFoodCostInBreve, senzaFoodCost } from "../../lib/calcoli/inCarta";
import CampoAutosalvato from "../../components/CampoAutosalvato";
import { fuoriDalleSezioni, percheNonEntraNelMenu } from "../../lib/calcoli/sezioniMenu";

const LEVEL_CLASS = {
  ok: "text-b58-olive-dark-testo",
  warning: "text-yellow-700",
  danger: "text-b58-terracotta-dark-testo",
  neutral: "text-b58-charcoal-soft",
};

export default function MenuDetail() {
  const { categorie, pronte } = useCategorieRicetta();
  const SECTIONS = useMemo(() => sezioniDelMenu(categorie), [categorie]);
  const chiaviSezioni = useMemo(() => SECTIONS.map((s) => s.category), [SECTIONS]);
  const { id } = useParams();
  const [menu, setMenu] = useState(null);
  const [items, setItems] = useState([]);
  const [allRecipes, setAllRecipes] = useState([]);
  const [allRecipeCosts, setAllRecipeCosts] = useState({});
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [activating, setActivating] = useState(false);

  const [addForms, setAddForms] = useState({}); // { [category]: { recipe_id, selling_price } }

  // Da dove si arriva: la scheda di una ricetta «pronta ma non in carta»
  // può mandare qui sé stessa (difetto n. 3 del collaudo, speculare al
  // n. 1). Si arriva col piatto già scelto nella sua categoria — resta da
  // scrivere il prezzo, che è la decisione, e da confermare.
  const [ricerca, setRicerca] = useSearchParams();
  const daAggiungere = ricerca.get("aggiungi");

  // ⚠️ Le righe di ricetta e l'anagrafica degli ingredienti non si
  // caricano più: servivano solo alla copia della formula del food cost
  // che stava qui dentro. Il simulatore ora chiede al database, che le
  // legge da sé — due giri in meno e una formula in meno.
  // 27/12/2026: un piatto col magazzino non collegato ha un costo che non
  // dice tutto. Si toglie QUI, una volta sola: medie, margini e simulatore
  // non vedono numeri parziali.
  const [incomplete, setIncomplete] = useState(() => new Set());

  const load = async () => {
    const m = await getMenu(id);
    const its = await listMenuItemsFull(id);
    const parziali = await listRicetteIncomplete();
    setMenu(m);
    setIncomplete(parziali);
    setItems(
      its.map((i) =>
        parziali.has(i.recipe_id)
          ? {
              ...i,
              incompleto: true,
              economics: { ...i.economics, food_cost_portion: null, food_cost_pct: null, gross_margin: null },
            }
          : i
      )
    );
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      load(),
      listRecipes().then(setAllRecipes),
      listAllRecipeCosts().then((c) =>
        setAllRecipeCosts(Object.fromEntries(c.map((x) => [x.recipe_id, x])))
      ),
    ])
      .catch((e) => {
        if (e.code === "PGRST116") setNotFound(true);
        else if (!cancelled) setError(e.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Il piatto arrivato dalla sua scheda si mette nel modulo della SUA
  // categoria, gia' scelto. Non si aggiunge da solo: il prezzo e' la
  // decisione, e quella resta di chi guarda.
  //
  // ⚠️ L'indirizzo si ripulisce subito, come per l'assegnazione dalla
  // pianta: senza, ricaricando la pagina il piatto tornerebbe a
  // riproporsi anche dopo essere stato messo in carta.
  useEffect(() => {
    if (!daAggiungere || loading || !pronte) return;
    const r = allRecipes.find((x) => x.id === daAggiungere);
    if (r) {
      const gia = items.some((i) => i.recipe_id === r.id);
      // ⚠️ Senza questa riga un finger food finiva in un modulo che nessuna
      //    sezione disegna: nessun errore, e nessun modulo (12/09/2026).
      const senzaPosto = percheNonEntraNelMenu(r.category, chiaviSezioni);
      if (gia) setError(`«${r.name}» è già in questo menu.`);
      else if (senzaPosto) setError(`«${r.name}»: ${senzaPosto}`);
      else setAddForms((f) => ({ ...f, [r.category]: { recipe_id: r.id, selling_price: "" } }));
    } else {
      setError("Quel piatto non risulta fra le ricette.");
    }
    const senza = new URLSearchParams(ricerca);
    senza.delete("aggiungi");
    setRicerca(senza, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daAggiungere, loading, allRecipes, items, pronte]);

  const itemsByCategory = useMemo(() => {
    const map = Object.fromEntries(chiaviSezioni.map((k) => [k, []]));
    items.forEach((i) => map[i.category]?.push(i));
    return map;
  }, [items, chiaviSezioni]);

  const categoryAverages = useMemo(() => {
    const result = {};
    SECTIONS.forEach(({ category }) => {
      const withPrice = itemsByCategory[category].filter((i) => i.economics?.food_cost_pct != null);
      if (withPrice.length === 0) {
        result[category] = null;
        return;
      }
      const avgPct =
        withPrice.reduce((s, i) => s + Number(i.economics.food_cost_pct), 0) / withPrice.length;
      const avgMargin =
        withPrice.reduce((s, i) => s + Number(i.economics.gross_margin), 0) / withPrice.length;
      result[category] = { avgPct, avgMargin };
    });
    return result;
  }, [itemsByCategory, SECTIONS]);

  const summary = useMemo(() => {
    const present = SECTIONS.map((s) => categoryAverages[s.category]).filter(Boolean);
    if (present.length === 0) return null;

    // ⚠️ MEDIA SU TUTTI I PIATTI, non media delle medie per categoria
    // (16/08/2026, coda del mandato di correzione, decisione di Alessio).
    // Prima ogni categoria pesava uguale: i dolci sono quasi sempre pochi
    // e cari, e con due dolci e dodici primi spostavano il numero come se
    // fossero metà del menu.
    //
    // ⚠️ E RESTA IL SECONDO DEI TRE NUMERI POSSIBILI. Il terzo — il food
    // cost pesato su QUANTO SI VENDE — è l'unico che serve davvero a
    // decidere i prezzi, e si potrà calcolare solo con gli scontrini
    // veri. Finché non c'è, la schermata lo dichiara accanto al numero:
    // senza quella riga, fra un anno questo verrebbe letto come se fosse
    // il terzo. È lavoro da chiedere, non da dedurre.
    const conPct = items.filter((i) => i.economics?.food_cost_pct != null);
    const conMargine = items.filter((i) => i.economics?.gross_margin != null);
    const weightedFoodCost = conPct.length
      ? conPct.reduce((s, i) => s + Number(i.economics.food_cost_pct), 0) / conPct.length
      : null;
    const weightedMargin = conMargine.length
      ? conMargine.reduce((s, i) => s + Number(i.economics.gross_margin), 0) / conMargine.length
      : null;

    const priced = items.filter((i) => i.economics?.gross_margin != null);
    const best = priced.length
      ? priced.reduce((a, b) => (Number(a.economics.gross_margin) > Number(b.economics.gross_margin) ? a : b))
      : null;
    const worst = priced.length
      ? priced.reduce((a, b) => (Number(a.economics.gross_margin) < Number(b.economics.gross_margin) ? a : b))
      : null;
    const overThreshold = items.filter((i) => foodCostLevel(i.economics?.food_cost_pct) === "danger");

    return { weightedFoodCost, weightedMargin, best, worst, overThreshold };
  }, [categoryAverages, items, SECTIONS]);

  // --- Simulatore what-if ---
  const [simMode, setSimMode] = useState("prezzo_ingrediente");
  const [simIngredientId, setSimIngredientId] = useState("");
  const [simPct, setSimPct] = useState("10");
  const [simSwapItemId, setSimSwapItemId] = useState("");
  const [simSwapRecipeId, setSimSwapRecipeId] = useState("");
  const [simSwapPrice, setSimSwapPrice] = useState("");
  const [simTargetItemId, setSimTargetItemId] = useState("");
  const [simTargetPct, setSimTargetPct] = useState("22");
  const [applyingPrice, setApplyingPrice] = useState(false);

  // ⚠️ La simulazione LA CALCOLA IL DATABASE (16/08/2026, Blocco 2 del
  // mandato di correzione). Qui c'era una terza copia della formula del
  // food cost che non conosceva le preparazioni: su una riga-componente
  // `ri.ingredient` è vuoto, quindi la schermata si ROMPEVA su ogni piatto
  // che contiene un semilavorato — e quando non si rompeva guardava un
  // livello solo, cioè rispondeva «nessun piatto è toccato» a un rincaro
  // che tocca tutto il menu attraverso un soffritto.
  //
  // Anche l'elenco degli ingredienti simulabili viene da lì: costruirlo
  // qui sui soli ingredienti diretti rendeva non selezionabile proprio
  // ciò che il simulatore vecchio non sapeva vedere.
  const [simIngredients, setSimIngredients] = useState([]);
  const [priceSimResults, setPriceSimResults] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listIngredientiDelMenu(id)
      .then((r) => !cancelled && setSimIngredients(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (simMode !== "prezzo_ingrediente" || !simIngredientId || simPct === "") {
      setPriceSimResults(null);
      return;
    }
    let cancelled = false;
    simulaPrezzoIngrediente(id, simIngredientId, simPct)
      .then((r) => !cancelled && setPriceSimResults(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [id, simMode, simIngredientId, simPct]);

  const swapCandidate = useMemo(() => {
    if (simMode !== "sostituzione" || !simSwapRecipeId) return null;
    const cost = allRecipeCosts[simSwapRecipeId];
    const price = Number(simSwapPrice) || 0;
    if (!cost || !price) return { cost, pct: null };
    return { cost, pct: (cost.food_cost_portion / price) * 100 };
  }, [simMode, simSwapRecipeId, simSwapPrice, allRecipeCosts]);

  const targetPriceResult = useMemo(() => {
    if (simMode !== "prezzo_target" || !simTargetItemId) return null;
    const item = items.find((i) => i.id === simTargetItemId);
    if (!item?.economics || item.incompleto) return null;
    const target = Number(simTargetPct);
    if (!target) return null;
    return {
      item,
      targetPrice: item.economics.food_cost_portion / (target / 100),
    };
  }, [simMode, simTargetItemId, simTargetPct, items]);

  if (notFound) return <Navigate to="/ricettario/menu" replace />;
  if (loading || !menu) {
    return <p className="testo-sala-grande text-b58-charcoal-soft max-w-5xl mx-auto">Caricamento…</p>;
  }

  const inputClass =
    "tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala-grande text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";

  const handleActivate = async () => {
    setActivating(true);
    try {
      const updated = await setActiveMenu(id);
      setMenu(updated);
    } catch (e) {
      setError(e.message);
    } finally {
      setActivating(false);
    }
  };

  // ⚠️ Un prezzo lasciato vuoto NON è zero. Prima `Number("") || 0`
  // scriveva 0,00 in silenzio: un piatto a zero non è un piatto gratis, è
  // un piatto che nessuno ha ancora prezzato — e mandava il food cost al
  // 100%, il margine sotto zero e la media del menu a valanga, tutti
  // numeri credibili e falsi. È la stessa forma dello scarto a zero.
  const prezzoScritto = (v) => {
    const s = String(v ?? "").trim();
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const handleAddItem = async (category) => {
    const form = addForms[category];
    if (!form?.recipe_id) return;
    const prezzo = prezzoScritto(form.selling_price);
    if (prezzo === null) {
      setError("Scrivi il prezzo del piatto: lasciandolo vuoto finirebbe in carta a 0,00 €.");
      return;
    }
    try {
      await addMenuItem(id, {
        recipe_id: form.recipe_id,
        category,
        selling_price: prezzo,
        position: itemsByCategory[category].length,
      });
      setAddForms((f) => ({ ...f, [category]: { recipe_id: "", selling_price: "" } }));
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const handlePriceChange = async (itemId, price) => {
    const prezzo = prezzoScritto(price);
    if (prezzo === null) {
      // Non si scrive niente e si ricarica: il campo torna al prezzo vero,
      // così si vede che la cancellatura non ha attaccato.
      setError("Il prezzo non può restare vuoto: il piatto andrebbe in carta a 0,00 €.");
      await load();
      return;
    }
    setError("");
    try {
      await updateMenuItemPrice(itemId, prezzo);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleRemoveItem = async (itemId) => {
    try {
      await removeMenuItem(itemId);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const applyTargetPrice = async () => {
    if (!targetPriceResult) return;
    setApplyingPrice(true);
    try {
      await updateMenuItemPrice(targetPriceResult.item.id, targetPriceResult.targetPrice);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setApplyingPrice(false);
    }
  };


  return (
    <div className="max-w-5xl mx-auto pb-16">
      <Link to="/ricettario/menu" className="tocco-bottone inline-flex items-center testo-sala-grande text-b58-charcoal-soft hover:text-b58-terracotta-testo">
        ← Menu
      </Link>

      {error && (
        <p className="testo-sala-grande text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 my-4">
          {error}
        </p>
      )}

      <div className="flex items-start justify-between gap-4 flex-wrap mt-3 mb-6">
        <div>
          <h1 className="font-display text-2xl text-b58-charcoal">{menu.name}</h1>
          {/* ⚠️ «Struttura 4-4-4-2» TOLTA insieme al «/4», ed è la regola
              dei cinque posti: lo stesso limite inventato era scritto in
              DUE punti, e togliendone uno solo l'altro avrebbe continuato a
              raccontarlo. Misurato: `menus.structure` è un predefinito del
              database che NESSUNA schermata permette di cambiare, e tutti e
              quattro i menu hanno lo stesso valore che nessuno ha scelto.
              ⚠️ La colonna resta nel database: toglierla è una migrazione
                 che nessuno ha chiesto, e un dato inerte non fa danno —
                 quello che lo faceva era mostrarlo come se fosse una regola. */}
        </div>
        {menu.is_active ? (
          <span className="testo-sala font-medium uppercase tracking-wide bg-b58-olive text-b58-sul-colore rounded-full px-3 py-1.5">
            Menu attivo
          </span>
        ) : (
          <button
            onClick={handleActivate}
            disabled={activating}
            className="rounded-lg bg-b58-inverso hover:bg-b58-inverso-soft disabled:opacity-60 transition-colors text-b58-sul-colore testo-sala-grande px-4 py-2"
          >
            {activating ? "Attivo…" : "Rendi attivo"}
          </button>
        )}
      </div>

      {/* Riepilogo */}
      {summary && (
        <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
          <h2 className="font-display testo-sala-titolo text-b58-charcoal mb-4">Riepilogo</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
            <div>
              <p className="testo-sala text-b58-charcoal-soft uppercase tracking-wide">Food cost medio</p>
              <p className={`text-xl font-medium ${LEVEL_CLASS[foodCostLevel(summary.weightedFoodCost)]}`}>
                {summary.weightedFoodCost != null ? `${summary.weightedFoodCost.toFixed(1)}%` : "—"}
              </p>
            </div>
            <div>
              <p className="testo-sala text-b58-charcoal-soft uppercase tracking-wide">Margine medio/coperto</p>
              <p className="text-xl font-medium text-b58-charcoal">
                {summary.weightedMargin != null ? formatEUR(summary.weightedMargin) : "—"}
              </p>
            </div>
            <div>
              <p className="testo-sala text-b58-charcoal-soft uppercase tracking-wide">Miglior margine</p>
              <p className="testo-sala-grande text-b58-charcoal">
                {summary.best ? `${summary.best.recipe.name} (${formatEUR(summary.best.economics.gross_margin)})` : "—"}
              </p>
            </div>
            <div>
              <p className="testo-sala text-b58-charcoal-soft uppercase tracking-wide">Peggior margine</p>
              <p className="testo-sala-grande text-b58-charcoal">
                {summary.worst ? `${summary.worst.recipe.name} (${formatEUR(summary.worst.economics.gross_margin)})` : "—"}
              </p>
            </div>
          </div>
          {/* ⚠️ Il numero e il suo limite viaggiano insieme. Senza questa
              riga, fra un anno «food cost medio» verrebbe letto come se
              fosse pesato sulle vendite — che è l'unico dei tre numeri
              che serve a decidere i prezzi, e oggi non si può calcolare. */}
          <p className="testo-sala text-b58-charcoal-soft/80 bg-b58-campo/70 rounded-lg px-3 py-2 ring-1 ring-b58-charcoal/10 mb-4">
            Media su tutti i piatti del menu, <strong>non pesata su quanto si vende</strong>:
            un piatto che esce due volte a sera conta come uno che esce venti. Il food cost
            pesato sulle vendite si potrà calcolare quando ci saranno gli scontrini veri.
          </p>
          {summary.overThreshold.length > 0 && (
            <p className="testo-sala-grande text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2">
              ⚠ {summary.overThreshold.length} piatt{summary.overThreshold.length === 1 ? "o" : "i"} sopra il 25% di food cost:{" "}
              {summary.overThreshold.map((i) => i.recipe.name).join(", ")}
            </p>
          )}
        </div>
      )}

      {items.some((i) => i.incompleto) && (
        <p className="testo-sala-grande text-b58-charcoal bg-b58-gold/15 ring-1 ring-b58-gold-dark/30 rounded-xl px-4 py-3 mb-6">
          <strong>Costo incompleto</strong>, fuori dalle medie e dai margini:{" "}
          {items.filter((i) => i.incompleto).map((i) => i.recipe.name).join(", ")}. Il magazzino non è
          ancora collegato: va fatto prima di rendere attivo il menu.
        </p>
      )}

      {/* 🔴 LE VOCI CHE NESSUNA SEZIONE MOSTRA (12/09/2026). Un finger food
          messo in questo menu prima del divieto c'è, e qui sotto non
          compariva da nessuna parte: si dichiara, non si tocca. */}
      {fuoriDalleSezioni(items, chiaviSezioni).length > 0 && (
        <div className="rounded-xl bg-b58-gold/15 ring-1 ring-b58-gold-dark/30 px-4 py-3 mb-6">
          <p className="testo-sala-grande text-b58-charcoal">
            <strong>Non compaiono in questa scheda né nel foglio stampato:</strong>
          </p>
          {/* ⚠️ Uno per riga: affiancati nella frase, i bersagli di due nomi
              su righe vicine si toccavano (misurato a 390 punti), e un dito
              fra le due righe apriva il piatto accanto. */}
          <ul>
            {fuoriDalleSezioni(items, chiaviSezioni).map((i) => (
              <li key={i.id}>
                <Link
                  to={`/ricettario/ricette/${i.recipe_id}`}
                  className="tocco-riga inline-flex items-center testo-sala-grande text-b58-charcoal underline"
                >
                  {i.recipe?.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="testo-sala text-b58-charcoal-soft mt-1">
            Sono finger food, e il menu non ha ancora un posto per loro.
            {menu.is_active && " In sala si ordinano lo stesso."} Si tolgono dalla loro scheda, in
            «Nei menu».
          </p>
        </div>
      )}

      {/* Sezioni 4-4-4-2 */}
      {SECTIONS.map(({ category, label }) => {
        const sectionItems = itemsByCategory[category];
        const catAvg = categoryAverages[category];
        // ⚠️ Solo i piatti pronti per la carta (20/08/2026, decisione di
        // Alessio). Il criterio sta in un posto solo, e chiede una
        // proprietà invece di elencare i tipi: un tipo nuovo domani non
        // ricompare qui da sé.
        const candidates = allRecipes.filter(
          (r) =>
            puoAndareInCarta(r) &&
            r.category === category &&
            !items.some((i) => i.recipe_id === r.id)
        );
        const form = addForms[category] ?? { recipe_id: "", selling_price: "" };

        return (
          <div key={category} className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display testo-sala-titolo text-b58-charcoal">
                {label}{" "}
                {/* 🔴 IL «/4» È SPARITO — decisione di Alessio del 27/08,
                    dopo aver visto «Secondi (5/4)»: un conteggio che supera
                    il proprio limite.
                    ⚠️ MISURATO PRIMA DI TOGLIERLO, perché la sua domanda era
                       giusta — «se è un limite che qualcuno ha deciso,
                       sparire il numero cancella l'avviso invece del
                       problema». Non lo è: quel 4 era un numero FISSO NEL
                       CODICE (`target: 4`), non leggeva niente, non
                       impediva niente e nessuno poteva cambiarlo. È la
                       famiglia di `RAPPRESENTANZA_PER_PERSON_THRESHOLD`
                       (15/08): un numero che vive nel testo di una
                       schermata e che nessun calcolo usa — cioè una regola
                       promessa e mai applicata.
                    ⚠️ Quanti piatti ci sono resta scritto: è un fatto. Ad
                       essere sparito è il paragone con un limite inventato. */}
                <span className="testo-sala-grande text-b58-charcoal-soft font-sans">
                  ({sectionItems.length})
                </span>
              </h2>
              {catAvg && (
                <span className={`testo-sala-grande font-medium ${LEVEL_CLASS[foodCostLevel(catAvg.avgPct)]}`}>
                  media {catAvg.avgPct.toFixed(1)}%
                </span>
              )}
            </div>

            {/* 🔴 SUL TELEFONO NON È PIÙ UNA TABELLA — 27/08/2026, visto da
                Alessio col telefono in mano: le intestazioni si leggevano
                attaccate («Food costMargine») e la colonna del margine
                restava fuori dal bordo.
                ⚠️ MISURATO a 375 punti: sei colonne larghe **347-356 punti**
                   dentro un contenitore da **295** — sbordo di 52-61. Il
                   riquadro scorreva di lato, quindi la pagina intera no: la
                   regola del 21/08 non era violata alla lettera, ma il
                   margine bisognava andarselo a cercare trascinando.
                ⚠️ E NON BASTAVA STRINGERE IL CAMPO PREZZO — l'ha detto
                   Alessio e la misura gli dà ragione: sei colonne di numeri
                   su uno schermo verticale non ci stanno comunque, e a
                   marzo i piatti saranno di più.
                🔴 I CAMPI STANNO IN UN POSTO SOLO (`VOCI`, qui sotto), ed è
                   la lezione del 18/08 sulle prenotazioni: due elenchi di
                   colonne divergono in silenzio, e a restare indietro è
                   sempre quello che si guarda di meno — cioè il telefono,
                   che è la strada maestra. */}
            {sectionItems.length > 0 && (
              <>
                {/* Sul telefono: un piatto per riquadro, coi suoi numeri sotto. */}
                <div className="md:hidden space-y-2 mb-3">
                  {sectionItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-b58-charcoal/10 bg-b58-campo p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">{nomeDelPiatto(item, id, menu)}</div>
                        <button
                          onClick={() => handleRemoveItem(item.id)}
                          className="tocco-bottone shrink-0 testo-sala text-b58-charcoal-soft hover:text-b58-terracotta-dark-testo"
                        >
                          Rimuovi
                        </button>
                      </div>
                      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                        {VOCI.map((v) => (
                          <div key={v.chiave} className="flex items-baseline justify-between gap-2">
                            <dt className="testo-sala text-b58-charcoal-soft">{v.titolo}</dt>
                            <dd className="testo-sala-grande">{v.mostra(item, handlePriceChange)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>

                {/* Sul computer resta la tabella: lì le sei colonne ci stanno. */}
                <table className="hidden md:table w-full testo-sala-grande mb-3">
                  <thead>
                    <tr className="text-left text-b58-charcoal-soft border-b border-b58-charcoal/10">
                      <th className="py-2 font-medium">Piatto</th>
                      {VOCI.map((v) => (
                        <th key={v.chiave} className="py-2 font-medium text-right">
                          {v.titolo}
                        </th>
                      ))}
                      <th className="py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sectionItems.map((item) => (
                      <tr key={item.id} className="border-b border-b58-charcoal/5 last:border-0">
                        <td className="py-2 text-b58-charcoal">{nomeDelPiatto(item, id, menu)}</td>
                        {VOCI.map((v) => (
                          <td key={v.chiave} className={`py-2 text-right ${v.classe?.(item) ?? ""}`}>
                            {v.mostra(item, handlePriceChange)}
                          </td>
                        ))}
                        <td className="py-2 text-right">
                          <button
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-b58-charcoal-soft hover:text-b58-terracotta-dark-testo testo-sala"
                          >
                            Rimuovi
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {candidates.length > 0 && (
              <div className="flex flex-wrap gap-2 items-center bg-b58-campo rounded-lg border border-b58-charcoal/10 p-2">
                <select
                  value={form.recipe_id}
                  onChange={(e) =>
                    setAddForms((f) => ({ ...f, [category]: { ...form, recipe_id: e.target.value } }))
                  }
                  className={`${inputClass} flex-1 min-w-[160px]`}
                >
                  <option value="">Aggiungi ricetta…</option>
                  {/* ⚠️ In un menu ATTIVO entrano solo i piatti segnati
                      «pronti per la carta» — lo impone il database. Qui i
                      non pronti si mostrano lo stesso, spenti e col
                      perché: nasconderli farebbe cercare per dieci minuti
                      un piatto che c'è, e che manca solo di una spunta. */}
                  {/* 🔴 LA SECONDA PORTA — 30/08. Il freno sul food cost
                      mancante vive nella striscia degli stati della scheda
                      ricetta, ma in carta ci si arriva anche da qui: un
                      controllo su una porta sola è teatro (trappola delle due
                      porte, 26/08). La regola è la stessa funzione. */}
                  {candidates.map((r) => {
                    const nonPronta = menu.is_active && !r.pronta_per_carta;
                    const senzaCosto = menu.is_active && senzaFoodCost(allRecipeCosts[r.id]);
                    const bloccata = nonPronta || senzaCosto;
                    return (
                      <option key={r.id} value={r.id} disabled={bloccata}>
                        {r.name}
                        {nonPronta ? " — non ancora pronta per la carta" : ""}
                        {!nonPronta && senzaCosto ? senzaFoodCostInBreve(allRecipeCosts[r.id]) : ""}
                      </option>
                    );
                  })}
                </select>
                <input
                  type="number"
                  step="0.5"
                  placeholder="Prezzo €"
                  value={form.selling_price}
                  onChange={(e) =>
                    setAddForms((f) => ({ ...f, [category]: { ...form, selling_price: e.target.value } }))
                  }
                  className={`${inputClass} w-28`}
                />
                <button
                  onClick={() => handleAddItem(category)}
                  disabled={!form.recipe_id}
                  className="tocco-campo rounded-lg bg-b58-azione text-b58-sul-colore testo-sala-grande px-4 py-2 disabled:opacity-60"
                >
                  + Aggiungi
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Simulatore what-if */}
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6">
        <h2 className="font-display testo-sala-titolo text-b58-charcoal mb-4">Simulatore what-if</h2>

        <div className="flex flex-wrap gap-2 mb-4">
          {[
            { value: "prezzo_ingrediente", label: "Aumento prezzo ingrediente" },
            { value: "sostituzione", label: "Sostituzione piatto" },
            { value: "prezzo_target", label: "Prezzo per food cost target" },
          ].map((m) => (
            <button
              key={m.value}
              onClick={() => setSimMode(m.value)}
              className={`testo-sala rounded-full px-3 py-1.5 border transition-colors ${
                simMode === m.value
                  ? "bg-b58-azione text-b58-sul-colore border-b58-azione"
                  : "border-b58-charcoal/15 text-b58-charcoal-soft"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {simMode === "prezzo_ingrediente" && (
          <div>
            <div className="flex flex-wrap gap-2 mb-3">
              <select
                value={simIngredientId}
                onChange={(e) => setSimIngredientId(e.target.value)}
                className={`${inputClass} flex-1 min-w-[180px]`}
              >
                <option value="">Seleziona ingrediente usato nel menu…</option>
                {simIngredients.map((i) => (
                  <option key={i.ingredient_id} value={i.ingredient_id}>
                    {i.nome}
                    {i.solo_in_preparazioni ? " (solo dentro preparazioni)" : ""}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={simPct}
                  onChange={(e) => setSimPct(e.target.value)}
                  className={`${inputClass} w-20`}
                />
                <span className="testo-sala-grande text-b58-charcoal-soft">% variazione</span>
              </div>
            </div>

            {priceSimResults && (
              priceSimResults.every((r) => items.some((i) => i.id === r.menu_item_id && i.incompleto)) ? (
                <p className="testo-sala-grande text-b58-charcoal-soft">
                  Questo ingrediente non è usato in nessun piatto del menu col costo completo.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full testo-sala-grande">
                    <thead>
                      <tr className="text-left text-b58-charcoal-soft border-b border-b58-charcoal/10">
                        <th className="py-2 font-medium">Piatto</th>
                        <th className="py-2 font-medium text-right">Food cost attuale</th>
                        <th className="py-2 font-medium text-right">Food cost simulato</th>
                        <th className="py-2 font-medium text-right">Food cost % simulato</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priceSimResults
                        .filter((r) => !items.some((i) => i.id === r.menu_item_id && i.incompleto))
                        .map((r) => (
                        <tr key={r.menu_item_id} className="border-b border-b58-charcoal/5 last:border-0">
                          <td className="py-2 text-b58-charcoal">
                            {r.piatto}
                            {/* Il caso che prima era invisibile: l'ingrediente
                                non è in questo piatto, è dentro qualcosa che
                                il piatto usa. */}
                            {r.via_preparazione && (
                              <span className="testo-sala text-b58-charcoal-soft bg-b58-cream-dark rounded-full px-2 py-0.5 ml-1.5">
                                attraverso una preparazione
                              </span>
                            )}
                          </td>
                          <td className="py-2 text-right text-b58-charcoal-soft">
                            {formatEUR(r.food_cost_attuale)}
                          </td>
                          <td className="py-2 text-right text-b58-charcoal">
                            {formatEUR(r.food_cost_simulato)}
                          </td>
                          <td className={`py-2 text-right font-medium ${LEVEL_CLASS[foodCostLevel(r.pct_simulata)]}`}>
                            {r.pct_simulata != null ? `${Number(r.pct_simulata).toFixed(1)}%` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </div>
        )}

        {simMode === "sostituzione" && (
          <div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
              <select
                value={simSwapItemId}
                onChange={(e) => {
                  setSimSwapItemId(e.target.value);
                  const item = items.find((i) => i.id === e.target.value);
                  setSimSwapPrice(item ? String(item.selling_price) : "");
                  setSimSwapRecipeId("");
                }}
                className={inputClass}
              >
                <option value="">Piatto da sostituire…</option>
                {items.filter((i) => !i.incompleto).map((i) => (
                  <option key={i.id} value={i.id}>{i.recipe.name}</option>
                ))}
              </select>
              <select
                value={simSwapRecipeId}
                onChange={(e) => setSimSwapRecipeId(e.target.value)}
                disabled={!simSwapItemId}
                className={inputClass}
              >
                <option value="">Con quale ricetta…</option>
                {allRecipes
                  .filter((r) => !incomplete.has(r.id))
                  .filter((r) => {
                    const current = items.find((i) => i.id === simSwapItemId);
                    // Stesso criterio: si simula uno scambio con qualcosa
                    // che in carta ci potrebbe andare davvero.
                    return (
                      puoAndareInCarta(r) &&
                      current &&
                      r.category === current.category &&
                      r.id !== current.recipe_id
                    );
                  })
                  .map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
              </select>
              <input
                type="number"
                step="0.5"
                value={simSwapPrice}
                onChange={(e) => setSimSwapPrice(e.target.value)}
                placeholder="Prezzo di vendita ipotetico"
                className={inputClass}
              />
            </div>

            {simSwapItemId && simSwapRecipeId && swapCandidate?.cost && (
              <div className="testo-sala-grande bg-b58-campo rounded-lg border border-b58-charcoal/10 p-3">
                {(() => {
                  const current = items.find((i) => i.id === simSwapItemId);
                  return (
                    <>
                      <p className="text-b58-charcoal-soft">
                        Attuale — {current.recipe.name}: food cost{" "}
                        {formatEUR(current.economics?.food_cost_portion)} (
                        {current.economics?.food_cost_pct != null ? `${Number(current.economics.food_cost_pct).toFixed(1)}%` : "—"})
                      </p>
                      <p className="text-b58-charcoal mt-1">
                        Sostituto — food cost {formatEUR(swapCandidate.cost.food_cost_portion)}
                        {swapCandidate.pct != null && (
                          <span className={`ml-1 font-medium ${LEVEL_CLASS[foodCostLevel(swapCandidate.pct)]}`}>
                            ({swapCandidate.pct.toFixed(1)}%)
                          </span>
                        )}
                      </p>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {simMode === "prezzo_target" && (
          <div>
            <div className="flex flex-wrap gap-2 mb-3">
              <select
                value={simTargetItemId}
                onChange={(e) => setSimTargetItemId(e.target.value)}
                className={`${inputClass} flex-1 min-w-[180px]`}
              >
                <option value="">Seleziona piatto…</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>{i.recipe.name}</option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={simTargetPct}
                  onChange={(e) => setSimTargetPct(e.target.value)}
                  className={`${inputClass} w-20`}
                />
                <span className="testo-sala-grande text-b58-charcoal-soft">% food cost target</span>
              </div>
            </div>

            {targetPriceResult && (
              <div className="testo-sala-grande bg-b58-campo rounded-lg border border-b58-charcoal/10 p-3 flex items-center justify-between flex-wrap gap-2">
                <p className="text-b58-charcoal">
                  Prezzo di vendita necessario:{" "}
                  <span className="font-medium testo-sala-titolo">{formatEUR(targetPriceResult.targetPrice)}</span>
                  <span className="text-b58-charcoal-soft">
                    {" "}(attuale {formatEUR(targetPriceResult.item.selling_price)})
                  </span>
                </p>
                <button
                  onClick={applyTargetPrice}
                  disabled={applyingPrice}
                  className="rounded-lg bg-b58-inverso text-b58-sul-colore testo-sala-grande px-3 py-1.5 disabled:opacity-60"
                >
                  {applyingPrice ? "Applico…" : "Applica questo prezzo"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// LE VOCI DI UN PIATTO IN CARTA — scritte UNA VOLTA (27/08/2026)
// =====================================================================
// 🔴 Le usano tutte e due le forme: i riquadri del telefono e la tabella
//    del computer. Due elenchi di colonne divergono in silenzio, e a
//    restare indietro è sempre quello che si guarda di meno — è la lezione
//    del 18/08 sulle prenotazioni, dove a rimanere indietro sarebbe stato
//    il telefono, cioè la strada maestra.
// La stagionalità delle ricette è per stagione (§2.5), non per mese — qui
// segnaliamo solo le ricette non marcate "tutto_anno", il controllo fine
// (mese corrente vs stagione) resta a vista dello chef.
// ⚠️ Sta FUORI dal componente dal 27/08: la usa anche `nomeDelPiatto`, che
//    serve tanto ai riquadri del telefono quanto alla tabella del computer.
const isOutOfSeason = (seasonality) =>
  seasonality?.length > 0 && !seasonality.includes("tutto_anno");

const VOCI = [
  {
    chiave: "food_cost",
    titolo: "Food cost",
    mostra: (item) => (item.incompleto ? "incompleto" : formatEUR(item.economics?.food_cost_portion)),
    classe: () => "text-b58-charcoal-soft",
  },
  {
    chiave: "prezzo",
    titolo: "Prezzo",
    // ⚠️ È un campo, non un numero: si corregge da qui, e si salva da sé.
    mostra: (item, onPrezzo) => (
      <CampoAutosalvato
        type="number"
        step="0.5"
        value={item.selling_price}
        onSave={(v) => onPrezzo(item.id, v)}
        className="w-20 tocco-campo rounded border border-b58-charcoal/15 px-2 py-1 testo-sala-grande text-right"
      />
    ),
  },
  {
    chiave: "food_cost_pct",
    titolo: "Food cost %",
    mostra: (item) =>
      item.economics?.food_cost_pct != null
        ? `${Number(item.economics.food_cost_pct).toFixed(1)}%`
        : "—",
    classe: (item) => `font-medium ${LEVEL_CLASS[foodCostLevel(item.economics?.food_cost_pct)]}`,
  },
  {
    chiave: "margine",
    titolo: "Margine",
    mostra: (item) => (item.incompleto ? "—" : formatEUR(item.economics?.gross_margin)),
    classe: () => "text-b58-charcoal",
  },
];

// Il nome, col passo che porta la propria destinazione: entrando in un
// piatto da qui, il ritorno riporta al menu e non all'elenco delle ricette.
function nomeDelPiatto(item, menuId, menu) {
  return (
    <>
      <Link
        to={`/ricettario/ricette/${item.recipe_id}`}
        state={{ percorso: [{ id: menuId, nome: menu?.name ?? "", a: `/ricettario/menu/${menuId}` }] }}
        className="tocco-testo hover:text-b58-terracotta-testo"
      >
        {item.recipe.name}
      </Link>
      {isOutOfSeason(item.recipe.seasonality) && (
        <span className="testo-sala text-b58-charcoal-soft ml-1.5">
          {/* I nomi delle stagioni, non i codici («tutto_anno»): stesso
              elenco della scheda della ricetta. */}
          (stagione: {item.recipe.seasonality.map((s) => labelFor(SEASONS, s).toLowerCase()).join(", ")})
        </span>
      )}
    </>
  );
}
