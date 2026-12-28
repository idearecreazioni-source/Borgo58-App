import TestoPasso from "./TestoPasso";
import { NoteCucina } from "./NoteCucina";
import { SegniDose } from "./SegnoDose";
import { useEffect, useState } from "react";
import { getResa, listCollegate, listComponenti } from "../lib/api/preparazioniCollegate";
import { listRecipeIngredientsDisplay } from "../lib/api/recipeIngredients";
import { listDaCollegare } from "../lib/api/ricettaDaCollegare";
import { listRecipeSteps } from "../lib/api/recipeSteps";
import {
  fattoreDaQuelloCheServe,
  ingredientiDiCucina,
  quantoServe,
  raggruppaPreparazioni,
} from "../lib/calcoli/preparazioni";
import { fattoreDa, numeroDose, scala } from "../lib/calcoli/moltiplicatore";

// LE PREPARAZIONI CHE SI APRONO DENTRO IL PIATTO (27/12/2026, richiesta di
// Alessio: «averle a portata di mano quando cucino»). Un tocco apre il
// riquadro, anche uno dentro l'altro, senza cambiare pagina. Si legge e basta.

async function leggiPreparazione(id) {
  const [resa, righe, daCollegare, passi, componenti, collegate] = await Promise.all([
    getResa(id),
    listRecipeIngredientsDisplay(id),
    listDaCollegare(id),
    listRecipeSteps(id),
    listComponenti(id),
    listCollegate(id),
  ]);
  return { resa, righe, daCollegare, passi, componenti, collegate };
}

// «Staccare» una preparazione: farne di più (o di meno) senza toccare il piatto.
function Stacca({ nome, resa, fattore, staccato, onStacca }) {
  const [scritto, setScritto] = useState("");
  const base = Number(resa?.yield_quantity) > 0 ? Number(resa.yield_quantity) : 1;
  const daResa = Number(resa?.yield_quantity) > 0;
  if (!staccato) {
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
          className="tocco-campo w-24 rounded-lg border border-b58-charcoal/15 bg-b58-parchment px-3 py-2 text-right text-b58-charcoal"
        />
        {daResa && resa.yield_unit}
      </label>
      <button type="button" onClick={() => onStacca(null)} className="tocco-bottone testo-sala text-b58-charcoal underline">
        Segui di nuovo il piatto
      </button>
    </div>
  );
}

function Riquadro({ voce, strada, fattoreSopra }) {
  const [staccato, setStaccato] = useState(null);
  const [aperto, setAperto] = useState(false);
  const [dati, setDati] = useState(null);
  const [errore, setErrore] = useState("");

  useEffect(() => {
    if (!aperto || dati) return undefined;
    let annullato = false;
    setErrore("");
    leggiPreparazione(voce.id)
      .then((d) => !annullato && setDati(d))
      .catch((e) => !annullato && setErrore(e.message));
    return () => {
      annullato = true;
    };
  }, [aperto, dati, voce.id]);

  // Una preparazione che contiene se stessa non si riapre all'infinito.
  const giro = strada.includes(voce.id);
  // Di suo si fa quanto ne serve qui; se non si può sapere, la ricetta intera
  // moltiplicata come il resto del piatto, e lo si dice.
  const perQui = dati ? fattoreDaQuelloCheServe(voce.dosi, dati.resa) : null;
  const fattore = staccato ?? perQui ?? fattoreSopra;
  const ingredienti = dati ? ingredientiDiCucina(dati.righe, dati.daCollegare, fattore) : [];
  const dentro = dati ? raggruppaPreparazioni(dati.componenti, dati.collegate, fattore) : [];

  return (
    <li className="rounded-lg border border-b58-charcoal/15 bg-b58-campo">
      <button
        type="button"
        aria-expanded={aperto}
        disabled={giro}
        onClick={() => setAperto((a) => !a)}
        className="tocco-bottone flex w-full items-start gap-2 px-3 py-2 text-left text-b58-charcoal"
      >
        <span aria-hidden="true">{aperto ? "▾" : "▸"}</span>
        <span>
          <span className="font-medium">{voce.nome}</span>
          {voce.usi.length > 0 && (
            <span className="block testo-sala text-b58-charcoal-soft">{voce.usi.join(" · ")}</span>
          )}
          {staccato !== null && (
            <span className="block testo-sala font-medium text-b58-ambra-dark-testo">
              Quantità scelta a parte dal piatto
            </span>
          )}
          {voce.nota && <span className="block testo-sala text-b58-charcoal-soft/80">{voce.nota}</span>}
        </span>
      </button>

      {aperto && (
        <div className="border-t border-b58-charcoal/10 px-3 py-2">
          {errore && <p className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
          {!dati && !errore && <p className="testo-sala text-b58-charcoal-soft">Caricamento…</p>}
          {dati && (
            <>
              <p className="testo-sala font-medium text-b58-ambra-dark-testo">
                {dati.resa?.yield_quantity != null
                  ? `Dosi per ${quantoServe(scala(dati.resa.yield_quantity, fattore), dati.resa.yield_unit)}`
                  : `Ricetta intera ×${numeroDose(Number(fattore.toPrecision(3)))}`}
                {staccato === null && perQui !== null && ", quello che serve qui"}
              </p>
              {staccato === null && perQui === null && (
                <p className="testo-sala text-b58-terracotta-dark-testo">
                  Non posso sapere quanto te ne serve (manca una dose o la resa, o le unità non si confrontano): sono
                  le dosi della ricetta intera{fattore !== 1 ? ` ×${numeroDose(Number(fattore.toPrecision(3)))}` : ""}.
                </p>
              )}
              {dati.resa?.yield_quantity != null && perQui !== null && fattore !== 1 && (
                <p className="testo-sala text-b58-charcoal-soft">
                  La ricetta intera rende {quantoServe(dati.resa.yield_quantity, dati.resa.yield_unit)}.
                </p>
              )}
              {fattore !== 1 && dati.passi.length > 0 && (
                <p className="testo-sala text-b58-terracotta-dark-testo">Nei passaggi cambiano solo le quantità in grassetto.</p>
              )}
              <Stacca
                nome={voce.nome}
                resa={dati.resa}
                fattore={fattore}
                staccato={staccato !== null}
                onStacca={setStaccato}
              />
              {dentro.length > 0 && (
                <ul className="my-2 space-y-2">
                  {dentro.map((v) => (
                    <Riquadro key={v.id} voce={v} strada={[...strada, voce.id]} fattoreSopra={fattore} />
                  ))}
                </ul>
              )}
              <ul className="divide-y divide-b58-charcoal/10">
                {ingredienti.map((r) => (
                  <li key={r.chiave} className="grid grid-cols-[6.5rem_1fr] gap-3 py-1.5">
                    <span className="text-right font-medium tabular-nums text-b58-charcoal">{r.quanto}</span>
                    <span className="text-b58-charcoal">
                      {r.nome}
                      {r.nota && <span className="block testo-sala text-b58-charcoal-soft/80">{r.nota}</span>}
                      <SegniDose riga={r.segni} />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="my-2 empty:hidden">
                <NoteCucina ricetta={dati.resa} />
              </div>
              {ingredienti.length === 0 && dentro.length === 0 && (
                <p className="testo-sala text-b58-charcoal-soft">Nessun ingrediente.</p>
              )}
              {dati.passi.length > 0 && (
                <ol className="mt-3 space-y-2">
                  {dati.passi.map((s, i) => (
                    <li key={s.id} className="grid grid-cols-[1.5rem_1fr] gap-2">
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
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default function PreparazioniApribili({ recipeId, fattore = 1 }) {
  const [letto, setLetto] = useState({ componenti: [], collegate: [] });
  const [errore, setErrore] = useState("");

  useEffect(() => {
    let annullato = false;
    setLetto({ componenti: [], collegate: [] });
    setErrore("");
    Promise.all([listComponenti(recipeId), listCollegate(recipeId)])
      .then(([componenti, collegate]) => {
        if (annullato) return;
        setLetto({ componenti, collegate });
      })
      .catch((e) => !annullato && setErrore(e.message));
    return () => {
      annullato = true;
    };
  }, [recipeId]);

  const voci = raggruppaPreparazioni(letto.componenti, letto.collegate, fattore);

  if (!errore && voci.length === 0) return null;

  return (
    <section className="mb-4 rounded-xl bg-b58-parchment p-4 ring-1 ring-b58-charcoal/10">
      <h2 className="mb-2 font-display font-semibold text-b58-charcoal">Preparazioni</h2>
      {errore && <p className="testo-sala text-b58-terracotta-dark-testo">Non riesco a leggerle: {errore}</p>}
      <ul className="space-y-2">
        {voci.map((v) => (
          <Riquadro key={v.id} voce={v} strada={[recipeId]} fattoreSopra={fattore} />
        ))}
      </ul>
    </section>
  );
}
