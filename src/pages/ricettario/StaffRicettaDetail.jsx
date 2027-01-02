import TestoPasso from "../../components/TestoPasso";
import { useCategorieRicetta } from "../../lib/useCategorieRicetta";
import { passoSenzaSegni } from "../../lib/calcoli/quantitaNeiPassi";
import { NoteCucina } from "../../components/NoteCucina";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { getRecipe, getRecipeAllergens } from "../../lib/api/recipes";
import { listRecipeSteps } from "../../lib/api/recipeSteps";
import { listRecipeIngredientsDisplay } from "../../lib/api/recipeIngredients";
import { listRecipeVideos } from "../../lib/api/recipeVideos";
import { listDaCollegare } from "../../lib/api/ricettaDaCollegare";
import PrintButton from "../../components/PrintButton";
import SchedaLinguette, { PreparazioniFraIngredienti } from "../../components/SchedaLinguette";
import Moltiplicatore from "../../components/Moltiplicatore";
import { numeroDose, scala } from "../../lib/calcoli/moltiplicatore";
import {
  ALLERGENS,
  COOKING_TECHNIQUES,
  eComponente,
  SEASONS,
  STEP_PHASES,
  VIDEO_PLATFORMS,
  labelFor,
} from "../../lib/constants";
import { stagioniNormalizzate } from "../../lib/calcoli/stagionalita";
import { rigaOriginale, soloQuantoBasta } from "../../lib/calcoli/bozzeRicetta";

// Scheda ricetta in SOLA LETTURA per lo staff (§3.5): ingredienti, quantità,
// fasi, HACCP, allergeni — nessun prezzo né food cost. Gli ingredienti arrivano
// dalla vista display (senza colonne economiche), non dalla tabella base.
export default function StaffRicettaDetail() {
  const { categorie } = useCategorieRicetta();
  const { id } = useParams();
  const [recipe, setRecipe] = useState(null);
  const [ingredients, setIngredients] = useState([]);
  const [steps, setSteps] = useState([]);
  const [allergens, setAllergens] = useState({ allergens: [], daVerificare: false, ingredienti: [], tracce: [] });
  const [videos, setVideos] = useState([]);
  const [molti, setMolti] = useState({ id, f: 1 });
  const fattore = molti.id === id ? molti.f : 1;
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMolti({ id, f: 1 });
    Promise.all([
      getRecipe(id),
      listRecipeIngredientsDisplay(id),
      listRecipeSteps(id),
      getRecipeAllergens(id),
      listRecipeVideos(id),
      listDaCollegare(id),
    ])
      .then(([rec, ing, st, al, vids, dc]) => {
        if (cancelled) return;
        setRecipe(rec);
        // ⚠️ In cucina un ingrediente è un ingrediente, collegato o no al
        // magazzino (25/10/2026): quelli ancora scritti a parole stanno
        // nella stessa tabella, dopo gli altri.
        setIngredients([
          // Sui «q.b.» la stima serve solo al costo: in cucina si legge «q.b.».
          ...ing.map((r) => (r.quanto_basta ? { ...r, quantity: "q.b.", unit: "" } : r)),
          ...dc.map((r) => ({
            recipe_ingredient_id: `dc-${r.id}`,
            ingredient_name: r.nome,
            prep_note: [r.nota, !r.quanto_basta && (r.quantita == null || !r.unita) ? rigaOriginale(r) : null].filter(Boolean).join(" · ") || null,
            dose_origine: r.dose_origine,
            da_provare: r.da_provare,
            dose_originale: r.dose_originale,
            quantity: r.quanto_basta ? "q.b." : (r.quantita ?? (soloQuantoBasta(r) ? "q.b." : "da completare")),
            unit: r.quanto_basta || r.quantita == null ? "" : (r.unita ?? ""),
          })),
        ]);
        setSteps(st);
        setAllergens(al);
        setVideos(vids);
      })
      .catch((e) => {
        if (e.code === "PGRST116") setNotFound(true);
        else if (!cancelled) setError(e.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const totalPrepMin = useMemo(
    () => steps.reduce((sum, s) => sum + (s.duration_min || 0), 0),
    [steps]
  );
  const ccpSteps = steps.filter((s) => s.is_haccp_ccp);

  if (notFound) return <Navigate to="/ricettario/ricette" replace />;
  if (loading || !recipe) {
    return <p className="testo-sala-grande text-b58-charcoal-soft max-w-3xl mx-auto">Caricamento…</p>;
  }

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <div className="flex items-center justify-between gap-4 print:hidden">
        <Link to="/ricettario/ricette" className="tocco-bottone inline-flex items-center testo-sala-grande text-b58-charcoal-soft hover:text-b58-terracotta-testo">
          ← Ricette
        </Link>
        <PrintButton />
      </div>

      {error && (
        <p className="testo-sala-grande text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 my-4">
          {error}
        </p>
      )}

      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mt-3 mb-6">
        <h1 className="font-display text-2xl text-b58-charcoal">{recipe.name}</h1>
        <p className="testo-sala-grande text-b58-charcoal-soft mt-1">
          {labelFor(categorie, recipe.category)}
          {recipe.subcategory ? ` · ${recipe.subcategory}` : ""}
          {/* ⚠️ Una preparazione non si fa a porzioni ma a dosi, con una
              resa: «1 porzioni» era la parola del piatto su una cosa che non
              lo è (12/09/2026). Finger e selezioni restano come prima. */}
          {recipe.recipe_type === "preparazione" ? "" : ` · ${recipe.portions_yield} porzioni`}
        </p>
        {/* Con «Tutto l'anno» e una stagione insieme (dati di prima) vince
            «Tutto l'anno», come sulla scheda che si modifica. */}
        {recipe.seasonality?.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {stagioniNormalizzate(recipe.seasonality).map((s) => (
              <span key={s} className="testo-sala bg-b58-olive/10 text-b58-olive-dark-testo rounded-full px-2.5 py-1">
                {labelFor(SEASONS, s)}
              </span>
            ))}
          </div>
        )}
        {steps.length > 0 && (
          <p className="testo-sala text-b58-charcoal-soft mt-3">⏱ {totalPrepMin} min totali</p>
        )}
      </div>

      <Moltiplicatore
        key={recipe.id}
        fattore={fattore}
        onFattore={(f) => setMolti({ id, f })}
        scelte={[
          !eComponente(recipe.recipe_type) &&
            recipe.portions_yield > 0 && { id: "porzioni", etichetta: "Porzioni", base: recipe.portions_yield },
          eComponente(recipe.recipe_type) &&
            recipe.yield_quantity > 0 && { id: "resa", etichetta: "Resa", base: recipe.yield_quantity, unita: recipe.yield_unit },
          ...ingredients.map(
            (ri) =>
              typeof ri.quantity !== "string" &&
              ri.quantity > 0 && { id: ri.recipe_ingredient_id, etichetta: ri.ingredient_name, base: ri.quantity, unita: ri.unit }
          ),
        ].filter(Boolean)}
      />

      <SchedaLinguette key={`schede-${recipe.id}`} recipe={recipe} fattore={fattore}>
        {({ righe: preparazioni, apri, tabellaInStampa }) => (
          <>
      {/* Ingredienti (senza prezzi) */}
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
        <h2 className="font-display testo-sala-titolo text-b58-charcoal mb-4">Ingredienti</h2>
        {preparazioni && <PreparazioniFraIngredienti righe={preparazioni} onApri={apri} />}
        {ingredients.every((ri) => preparazioni && ri.is_preparation) ? (
          !preparazioni?.length && <p className="testo-sala-grande text-b58-charcoal-soft">Nessun ingrediente.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full testo-sala-grande">
              <thead>
                <tr className="text-left text-b58-charcoal-soft border-b border-b58-charcoal/10">
                  <th className="py-2 font-medium">Ingrediente</th>
                  <th className="py-2 font-medium">Quantità</th>
                </tr>
              </thead>
              <tbody>
                {ingredients.filter((ri) => !(preparazioni && ri.is_preparation)).map((ri) => (
                  <tr key={ri.recipe_ingredient_id} className="border-b border-b58-charcoal/5 last:border-0">
                    <td className="py-2 text-b58-charcoal">
                      {ri.ingredient_name}
                      {ri.is_preparation && (
                        <span className="testo-sala text-b58-charcoal-soft bg-b58-cream-dark rounded-full px-2 py-0.5 ml-1.5">
                          preparazione
                        </span>
                      )}
                      {ri.prep_note && (
                        <div className="testo-sala text-b58-charcoal-soft">{ri.prep_note}</div>
                      )}
                    </td>
                    <td className="py-2 text-b58-charcoal-soft">
                      {typeof ri.quantity === "string" ? ri.quantity : numeroDose(scala(ri.quantity, fattore))} {ri.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fasi */}
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
        <h2 className="font-display testo-sala-titolo text-b58-charcoal mb-4">Fasi di preparazione</h2>
        {steps.length === 0 ? (
          <p className="testo-sala-grande text-b58-charcoal-soft">Nessuna fase.</p>
        ) : (
          <ol className="space-y-2">
            {steps.map((s, idx) => (
              <li
                key={s.id}
                className={`rounded-lg border p-3 ${
                  s.is_haccp_ccp ? "border-b58-terracotta bg-b58-terracotta/5" : "border-b58-charcoal/10 bg-b58-campo"
                }`}
              >
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="testo-sala font-medium text-b58-charcoal-soft">
                    {idx + 1}. {labelFor(STEP_PHASES, s.phase)}
                  </span>
                  {s.technique && (
                    <span className="testo-sala text-b58-charcoal-soft bg-b58-cream-dark rounded-full px-2 py-0.5">
                      {labelFor(COOKING_TECHNIQUES, s.technique)}
                    </span>
                  )}
                  {s.is_haccp_ccp && (
                    <span className="testo-sala text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-full px-2 py-0.5 font-medium">
                      CCP HACCP
                    </span>
                  )}
                </div>
                <p className="testo-sala-grande text-b58-charcoal">
                  <TestoPasso testo={s.description} fattore={fattore} />
                </p>
                <p className="testo-sala text-b58-charcoal-soft mt-1">
                  {s.duration_min ? `${s.duration_min} min` : ""}
                  {s.temperature_c ? ` · ${s.temperature_c}` : ""}
                  {s.equipment ? ` · ${s.equipment}` : ""}
                </p>
                {s.is_haccp_ccp && (s.haccp_limit || s.haccp_action) && (
                  <p className="testo-sala text-b58-terracotta-dark-testo mt-1">
                    {s.haccp_limit && <>Limite: {s.haccp_limit}. </>}
                    {s.haccp_action && <>Azione: {s.haccp_action}.</>}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mb-6 empty:hidden">
        <NoteCucina ricetta={recipe} studio={false} tabellaInStampa={tabellaInStampa} />
      </div>

      {/* Video ricetta */}
      {videos.length > 0 && (
        <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
          <h2 className="font-display testo-sala-titolo text-b58-charcoal mb-4">Video ricetta</h2>
          <ul className="space-y-2">
            {videos.map((v) => (
              <li key={v.id} className="bg-b58-campo rounded-lg border border-b58-charcoal/10 px-3 py-2">
                <a
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tocco-testo testo-sala-grande text-b58-terracotta-testo hover:text-b58-terracotta-dark-testo break-all"
                >
                  {v.url}
                </a>
                <div className="testo-sala text-b58-charcoal-soft">
                  {labelFor(VIDEO_PLATFORMS, v.platform)}
                  {v.note ? ` · ${v.note}` : ""}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* HACCP e Allergeni */}
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6">
        <h2 className="font-display testo-sala-titolo text-b58-charcoal mb-4">HACCP e Allergeni</h2>
        <div className="mb-4">
          <p className="testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft mb-2">Allergeni</p>
          {allergens.daVerificare && (
            <p className="mb-2 rounded bg-red-50 px-3 py-2 testo-sala-grande text-red-800">
              <strong>Elenco non verificato.</strong> Questi ingredienti non sono ancora stati
              controllati: {allergens.ingredienti.join(", ")}. Se un cliente chiede di un&apos;allergia,
              guarda l&apos;etichetta del prodotto — non fidarti di questo elenco.
            </p>
          )}
          {allergens.allergens.length === 0 ? (
            <p className="testo-sala-grande text-b58-charcoal-soft/60">
              {allergens.daVerificare ? "Nessuno risulta, ma nessuno l'ha guardato." : "Nessuno."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {allergens.allergens.map((a) => (
                <span key={a} className="testo-sala bg-b58-terracotta/10 text-b58-terracotta-dark-testo rounded-full px-2.5 py-1">
                  {labelFor(ALLERGENS, a)}
                </span>
              ))}
            </div>
          )}
          {allergens.tracce.length > 0 && (
            <p className="mt-2 testo-sala-grande text-b58-charcoal-soft">
              <strong>Può contenere tracce di:</strong>{" "}
              {allergens.tracce.map((a) => labelFor(ALLERGENS, a)).join(", ")} — non è un
              ingrediente, è il rischio che lo stabilimento del produttore lavori anche quello.
            </p>
          )}
        </div>
        <div>
          <p className="testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft mb-2">
            Punti Critici di Controllo
          </p>
          {ccpSteps.length === 0 ? (
            <p className="testo-sala-grande text-b58-charcoal-soft/60">Nessun CCP definito.</p>
          ) : (
            <ul className="space-y-1.5">
              {ccpSteps.map((s) => (
                <li key={s.id} className="testo-sala-grande text-b58-charcoal-soft">
                  <span className="text-b58-charcoal">{passoSenzaSegni(s.description)}</span>
                  {s.haccp_limit && <> — limite: {s.haccp_limit}</>}
                  {s.haccp_action && <>, azione: {s.haccp_action}</>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
          </>
        )}
      </SchedaLinguette>
    </div>
  );
}
