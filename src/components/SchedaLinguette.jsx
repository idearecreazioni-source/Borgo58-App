import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TestoPasso from "./TestoPasso";
import { NoteCucina } from "./NoteCucina";
import { SegniDose } from "./SegnoDose";
import AppuntiRicetta from "./AppuntiRicetta";
import { TabellaConservazione } from "./TabellaConservazione";
import { haConservazione } from "../lib/calcoli/conservazione";
import { leggiAlbero } from "../lib/api/alberoPreparazioni";
import { alberoPreparazioni, ingredientiDiCucina, quantoServe, righeDiPreparazione } from "../lib/calcoli/preparazioni";
import { fattoreDa, numeroDose, scala } from "../lib/calcoli/moltiplicatore";

// LA SCHEDA A LINGUETTE (30/12/2026, modello scelto da Alessio): la prima
// linguetta è la ricetta aperta, le altre le sue preparazioni, anche quelle
// dentro un'altra. Le stesse preparazioni stanno fra gli ingredienti, e un
// tocco apre la loro linguetta. In stampa escono tutte.

const scheda = "mb-4 rounded-xl bg-b58-parchment p-4 ring-1 ring-b58-charcoal/10";
const titoletto = "mb-2 font-display font-semibold text-b58-charcoal";

/** Le preparazioni in cima agli ingredienti. */
export function PreparazioniFraIngredienti({ righe, onApri }) {
  if (righe.length === 0) return null;
  return (
    <ul className="divide-y divide-b58-charcoal/10 border-b border-b58-charcoal/10">
      {righe.map((r) => (
        <li key={r.chiave}>
          <button
            type="button"
            onClick={() => onApri(r.id)}
            className="tocco-bottone grid w-full grid-cols-[6.5rem_1fr] gap-3 py-2 text-left"
          >
            <span className="text-right font-medium tabular-nums text-b58-charcoal">{r.quanto ?? ""}</span>
            <span className="text-b58-charcoal">
              <span className="underline decoration-b58-charcoal/30">{r.nome}</span>
              <span aria-hidden="true" className="print:hidden"> ›</span>
              <span className="sr-only">, preparazione: apri la sua linguetta</span>
              {r.uso && <span className="block testo-sala text-b58-charcoal-soft">{r.uso}</span>}
              {r.nota && <span className="block testo-sala text-b58-charcoal-soft/80">{r.nota}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// «Staccare» una preparazione: farne di più (o di meno) senza toccare il piatto.
function Stacca({ voce, onStacca }) {
  const [scritto, setScritto] = useState("");
  const { nome, fattore, staccato, dati } = voce;
  const daResa = Number(dati.resa?.yield_quantity) > 0;
  const base = daResa ? Number(dati.resa.yield_quantity) : 1;
  if (staccato === null) {
    return (
      <button
        type="button"
        onClick={() => {
          setScritto("");
          onStacca(fattore);
        }}
        className="tocco-bottone testo-sala text-b58-charcoal underline print:hidden"
      >
        Fanne una quantità diversa
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <label className="flex items-center gap-2 testo-sala text-b58-charcoal">
        {daResa ? "Ne voglio" : "Quante volte (×)"}
        <input
          aria-label={`Quanto ne vuoi di ${nome}`}
          inputMode="decimal"
          value={scritto}
          placeholder={numeroDose(Number((base * fattore).toPrecision(4))).replace(/\./g, "")}
          onChange={(e) => {
            setScritto(e.target.value);
            const f = fattoreDa(e.target.value, base);
            if (f) onStacca(f);
          }}
          className="tocco-campo w-24 rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 text-right text-b58-charcoal"
        />
        {daResa && dati.resa.yield_unit}
      </label>
      <button type="button" onClick={() => onStacca(null)} className="tocco-bottone testo-sala text-b58-charcoal underline">
        Segui di nuovo il piatto
      </button>
    </div>
  );
}

function Preparazione({ voce, nomi, studio, isTitolare, onApri, onStacca, onRiprova, passoDaQui }) {
  const { dati, fattore, perQui, staccato } = voce;
  const ingredienti = ingredientiDiCucina(dati.righe, dati.daCollegare, fattore);
  const dentro = righeDiPreparazione(dati.componenti, dati.collegate, fattore);
  const serve = voce.servePer.map((id) => nomi.get(id)).filter(Boolean).join(", ");
  if (dati.errore) {
    return (
      <div className={scheda}>
        <h2 className="font-display testo-sala-titolo text-b58-charcoal">{voce.nome}</h2>
        <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">
          Non riesco a leggere questa preparazione: {dati.errore}
        </p>
        <button type="button" onClick={onRiprova} className="tocco-bottone testo-sala text-b58-charcoal underline">
          Riprova
        </button>
      </div>
    );
  }
  return (
    <>
      <div className={scheda}>
        <h2 className="font-display testo-sala-titolo text-b58-charcoal">{voce.nome}</h2>
        <p className="testo-sala text-b58-charcoal-soft">Serve per: {serve}</p>
        <p className="mt-2 testo-sala font-medium text-b58-ambra-dark-testo">
          {dati.resa?.yield_quantity != null
            ? `Dosi per ${quantoServe(scala(dati.resa.yield_quantity, fattore), dati.resa.yield_unit)}`
            : `Ricetta intera ×${numeroDose(Number(fattore.toPrecision(3)))}`}
          {staccato !== null ? ", quantità scelta a parte dal piatto" : perQui !== null ? ", quello che serve qui" : ""}
        </p>
        {dati.resa?.yield_quantity != null && fattore !== 1 && (
          <p className="testo-sala text-b58-charcoal-soft">
            La ricetta intera rende {quantoServe(dati.resa.yield_quantity, dati.resa.yield_unit)}.
          </p>
        )}
        {staccato === null && perQui === null && (
          <p className="testo-sala text-b58-terracotta-dark-testo">
            Non posso sapere quanto te ne serve (manca una dose o la resa, o le unità non si confrontano): sono le dosi
            della ricetta intera{fattore !== 1 ? ` ×${numeroDose(Number(fattore.toPrecision(3)))}` : ""}.
          </p>
        )}
        {fattore !== 1 && dati.passi.length > 0 && (
          <p className="testo-sala text-b58-terracotta-dark-testo">Nei passaggi cambiano solo le quantità in grassetto.</p>
        )}
        <div className="flex flex-wrap items-center gap-x-4">
          <Stacca voce={voce} onStacca={(f) => onStacca(voce.id, f)} />
          <Link
            to={`/ricettario/ricette/${voce.id}`}
            state={passoDaQui}
            className="tocco-testo testo-sala text-b58-charcoal underline print:hidden"
          >
            Apri la sua ricetta
          </Link>
        </div>
      </div>

      <section className={scheda}>
        <h3 className={titoletto}>Ingredienti</h3>
        <PreparazioniFraIngredienti righe={dentro} onApri={onApri} />
        <ul className="divide-y divide-b58-charcoal/10">
          {ingredienti.map((r) => (
            <li key={r.chiave} className="grid grid-cols-[6.5rem_1fr] gap-3 py-2">
              <span className="text-right font-medium tabular-nums text-b58-charcoal">{r.quanto}</span>
              <span className="text-b58-charcoal">
                {r.nome}
                {r.originale && (studio || r.incompleta) && (
                  <span className="block testo-sala text-b58-ambra-dark-testo">{r.originale}</span>
                )}
                {r.nota && <span className="block testo-sala text-b58-charcoal-soft/80">{r.nota}</span>}
                {studio && <SegniDose riga={r.segni} />}
              </span>
            </li>
          ))}
        </ul>
        {ingredienti.length === 0 && dentro.length === 0 && (
          <p className="testo-sala text-b58-charcoal-soft">Nessun ingrediente.</p>
        )}
      </section>

      {dati.passi.length > 0 && (
        <section className={scheda}>
          <h3 className={titoletto}>Procedimento</h3>
          <ol className="space-y-2">
            {dati.passi.map((s, i) => (
              <li key={s.id} className="grid grid-cols-[2rem_1fr] gap-2">
                <span className="text-b58-charcoal-soft">{i + 1}.</span>
                <div>
                  <p className="text-b58-charcoal">
                    <TestoPasso testo={s.description} fattore={fattore} />
                  </p>
                  {(s.duration_min || s.temperature_c || s.equipment) && (
                    <p className="testo-sala text-b58-charcoal-soft">
                      {[s.duration_min ? `${s.duration_min} min` : null, s.temperature_c, s.equipment]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {s.is_haccp_ccp && (
                    <p className="testo-sala text-b58-terracotta-dark-testo">
                      Punto critico{s.haccp_limit ? `: ${s.haccp_limit}` : ""}
                      {s.haccp_action ? `. ${s.haccp_action}` : ""}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mb-4 space-y-3 empty:hidden">
        <NoteCucina ricetta={dati.resa} studio={studio} tabellaInStampa />
        {studio && isTitolare && <AppuntiRicetta key={voce.id} recipeId={voce.id} />}
      </div>
    </>
  );
}

/**
 * `children({ righe, apri })` disegna la ricetta aperta: `righe` sono le sue
 * preparazioni da mettere fra gli ingredienti, `null` finché non sono lette
 * (in quel caso gli ingredienti si mostrano come stanno).
 */
export default function SchedaLinguette({ recipe, fattore = 1, studio = false, isTitolare = false, passoDaQui, children }) {
  const [albero, setAlbero] = useState(null);
  const [errore, setErrore] = useState("");
  const [parte, setParte] = useState(recipe.id);
  const [staccati, setStaccati] = useState({});
  const [giro, setGiro] = useState(0);

  useEffect(() => {
    let annullato = false;
    setAlbero(null);
    setErrore("");
    setParte(recipe.id);
    setStaccati({});
    leggiAlbero(recipe.id)
      .then((a) => !annullato && setAlbero(a))
      .catch((e) => !annullato && setErrore(e.message));
    return () => {
      annullato = true;
    };
  }, [recipe.id, giro]);

  const voci = albero ? alberoPreparazioni({ radiceId: recipe.id, ...albero, fattore, staccati }) : [];
  const righe = albero ? righeDiPreparazione(albero.radice.componenti, albero.radice.collegate, fattore) : null;
  const nomi = new Map([[recipe.id, recipe.name], ...voci.map((v) => [v.id, v.nome])]);
  const linguette = [{ id: recipe.id, nome: recipe.name }, ...voci];
  const aperta = nomi.has(parte) ? parte : recipe.id;
  const diCosa = recipe.recipe_type === "piatto_finito" ? "piatto finito" : "ricetta principale";

  const apri = (id) => {
    setParte(id);
    document.getElementById(`linguetta-${id}`)?.focus();
  };
  // Le frecce si spostano fra le linguette, come si aspetta chi usa la tastiera.
  const conLeFrecce = (e) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const i = linguette.findIndex((l) => l.id === aperta);
    apri(linguette[(i + passo + linguette.length) % linguette.length].id);
  };

  const conLinguette = voci.length > 0;
  // La tabella di stampa: le preparazioni nell'ordine di lavoro, poi il piatto.
  const daTabella = conLinguette
    ? [...voci.map((v) => ({ id: v.id, nome: v.nome, ricetta: v.dati.resa })), { id: recipe.id, nome: recipe.name, ricetta: recipe }].filter(
        (x) => x.ricetta && haConservazione(x.ricetta)
      )
    : [];

  return (
    <>
      {errore && (
        <div className="mb-4">
          <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">
            Non riesco a leggere le preparazioni: {errore}
          </p>
          <button type="button" onClick={() => setGiro((g) => g + 1)} className="tocco-bottone testo-sala text-b58-charcoal underline">
            Riprova
          </button>
        </div>
      )}
      {!albero && !errore && <p className="mb-2 testo-sala text-b58-charcoal-soft">Leggo le preparazioni…</p>}
      {conLinguette && (
        <div role="tablist" aria-label="Parti della ricetta" className="mb-3 flex flex-wrap gap-2 print:hidden">
          {linguette.map((l) => {
            const scelta = l.id === aperta;
            const principale = l.id === recipe.id;
            return (
              <button
                key={l.id}
                id={`linguetta-${l.id}`}
                type="button"
                role="tab"
                aria-selected={scelta}
                aria-controls={`parte-${l.id}`}
                tabIndex={scelta ? 0 : -1}
                onClick={() => setParte(l.id)}
                onKeyDown={conLeFrecce}
                className={`tocco-bottone rounded-lg border px-4 text-left text-b58-charcoal ${
                  principale ? "bg-b58-olive/20" : "bg-b58-parchment"
                } ${scelta ? "border-b58-charcoal font-semibold" : "border-b58-charcoal/20"}`}
              >
                {l.nome}
                {principale && <span className="sr-only">, {diCosa}</span>}
              </button>
            );
          })}
        </div>
      )}
      {voci.map((v) => (
        <div
          key={v.id}
          role="tabpanel"
          id={`parte-${v.id}`}
          aria-labelledby={`linguetta-${v.id}`}
          className={aperta === v.id ? "" : "hidden print:block"}
        >
          <Preparazione
            voce={v}
            nomi={nomi}
            studio={studio}
            isTitolare={isTitolare}
            passoDaQui={passoDaQui}
            onApri={apri}
            onRiprova={() => setGiro((g) => g + 1)}
            onStacca={(id, f) => setStaccati((s) => ({ ...s, [id]: f }))}
          />
        </div>
      ))}
      <div
        {...(conLinguette ? { role: "tabpanel", id: `parte-${recipe.id}`, "aria-labelledby": `linguetta-${recipe.id}` } : {})}
        className={aperta === recipe.id ? "" : "hidden print:block"}
      >
        {conLinguette && recipe.recipe_type === "piatto_finito" && (
          <h2 className="hidden print:block mb-2 font-display testo-sala-titolo text-b58-charcoal">Finitura del piatto</h2>
        )}
        {children({ righe, apri, tabellaInStampa: daTabella.length > 0 })}
      </div>
      <TabellaConservazione parti={daTabella} />
    </>
  );
}
