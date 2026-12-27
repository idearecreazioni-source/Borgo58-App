import { useEffect, useState } from "react";
import { getResa, listCollegate, listComponenti } from "../lib/api/preparazioniCollegate";
import { listRecipeIngredientsDisplay } from "../lib/api/recipeIngredients";
import { listDaCollegare } from "../lib/api/ricettaDaCollegare";
import { listRecipeSteps } from "../lib/api/recipeSteps";
import { ingredientiDiCucina, quantoServe, raggruppaPreparazioni } from "../lib/calcoli/preparazioni";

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
  return {
    resa: quantoServe(resa?.yield_quantity, resa?.yield_unit),
    ingredienti: ingredientiDiCucina(righe, daCollegare),
    passi,
    dentro: raggruppaPreparazioni(componenti, collegate),
  };
}

function Riquadro({ voce, strada }) {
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
        </span>
      </button>

      {aperto && (
        <div className="border-t border-b58-charcoal/10 px-3 py-2">
          {errore && <p className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
          {!dati && !errore && <p className="testo-sala text-b58-charcoal-soft">Caricamento…</p>}
          {dati && (
            <>
              {dati.resa && <p className="testo-sala text-b58-charcoal-soft">Resa {dati.resa}</p>}
              {dati.dentro.length > 0 && (
                <ul className="my-2 space-y-2">
                  {dati.dentro.map((v) => (
                    <Riquadro key={v.id} voce={v} strada={[...strada, voce.id]} />
                  ))}
                </ul>
              )}
              <ul className="divide-y divide-b58-charcoal/10">
                {dati.ingredienti.map((r) => (
                  <li key={r.chiave} className="grid grid-cols-[6.5rem_1fr] gap-3 py-1.5">
                    <span className="text-right font-medium tabular-nums text-b58-charcoal">{r.quanto}</span>
                    <span className="text-b58-charcoal">
                      {r.nome}
                      {r.nota && <span className="block testo-sala text-b58-charcoal-soft/80">{r.nota}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {dati.ingredienti.length === 0 && dati.dentro.length === 0 && (
                <p className="testo-sala text-b58-charcoal-soft">Nessun ingrediente.</p>
              )}
              {dati.passi.length > 0 && (
                <ol className="mt-3 space-y-2">
                  {dati.passi.map((s, i) => (
                    <li key={s.id} className="grid grid-cols-[1.5rem_1fr] gap-2">
                      <span className="text-b58-charcoal-soft">{i + 1}.</span>
                      <div>
                        <p className="text-b58-charcoal">{s.description}</p>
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

export default function PreparazioniApribili({ recipeId, onCollegate }) {
  const [voci, setVoci] = useState([]);
  const [errore, setErrore] = useState("");

  useEffect(() => {
    let annullato = false;
    setVoci([]);
    setErrore("");
    Promise.all([listComponenti(recipeId), listCollegate(recipeId)])
      .then(([componenti, collegate]) => {
        if (annullato) return;
        setVoci(raggruppaPreparazioni(componenti, collegate));
        // Collegate solo per cucinare: il costo del piatto non le conta.
        const contate = new Set(componenti.map((r) => r.component?.id));
        onCollegate?.([
          ...new Set(collegate.filter((c) => !contate.has(c.preparazione?.id)).map((c) => c.preparazione?.name)),
        ]);
      })
      .catch((e) => !annullato && setErrore(e.message));
    return () => {
      annullato = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipeId]);

  if (!errore && voci.length === 0) return null;

  return (
    <section className="mb-4 rounded-xl bg-b58-parchment p-4 ring-1 ring-b58-charcoal/10">
      <h2 className="mb-2 font-display font-semibold text-b58-charcoal">Preparazioni</h2>
      {errore && <p className="testo-sala text-b58-terracotta-dark-testo">Non riesco a leggerle: {errore}</p>}
      <ul className="space-y-2">
        {voci.map((v) => (
          <Riquadro key={v.id} voce={v} strada={[recipeId]} />
        ))}
      </ul>
    </section>
  );
}
