import { useState } from "react";
import { fattoreDa, numeroDose } from "../lib/calcoli/moltiplicatore";

// «Calcola da»: porzioni, resa, un ingrediente che hai sulla bilancia, o
// semplicemente quante volte.

const campo = "tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 text-b58-charcoal";

export default function Moltiplicatore({ scelte, fattore, onFattore }) {
  // La scheda si apre pulita: i campi compaiono solo a chi li chiede.
  const [aperto, setAperto] = useState(false);
  const tutte = [...scelte, { id: "volte", etichetta: "Quante volte (×)", base: 1 }];
  const [id, setId] = useState(null);
  const [scritto, setScritto] = useState(null); // null = si mostra il valore calcolato
  const scelta = tutte.find((s) => s.id === id) ?? tutte[0];
  const calcolato = numeroDose(Number((scelta.base * fattore).toPrecision(4))).replace(/\./g, "");

  return (
    <div className="mb-4 rounded-xl bg-b58-parchment p-4 ring-1 ring-b58-charcoal/10 print:p-2">
      {!aperto && (
        <button
          type="button"
          onClick={() => setAperto(true)}
          className="tocco-bottone rounded-lg border border-b58-charcoal/20 px-4 text-b58-charcoal print:hidden"
        >
          Moltiplica le dosi
        </button>
      )}
      {aperto && (
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <label className="flex flex-1 items-center gap-2 text-b58-charcoal">
          <span className="shrink-0">Calcola da</span>
          <select
            value={scelta.id}
            onChange={(e) => {
              setId(e.target.value);
              setScritto(null);
            }}
            className={`${campo} min-w-0 flex-1`}
          >
            {tutte.map((s) => (
              <option key={s.id} value={s.id}>
                {s.etichetta}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="Quanto ne vuoi"
          inputMode="decimal"
          value={scritto ?? calcolato}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setScritto(e.target.value);
            const f = fattoreDa(e.target.value, scelta.base);
            if (f) onFattore(f);
          }}
          onBlur={() => setScritto(null)}
          className={`${campo} w-28 text-right`}
        />
        {scelta.unita && <span className="text-b58-charcoal-soft">{scelta.unita}</span>}
      </div>
      )}

      {fattore !== 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-3 print:mt-0">
          <strong className="rounded-full bg-b58-ambra/20 px-3 py-0.5 text-b58-ambra-dark-testo">
            Dosi ×{numeroDose(Number(fattore.toPrecision(3)))}
          </strong>
          <button
            type="button"
            onClick={() => {
              setScritto(null);
              onFattore(1);
            }}
            className="tocco-bottone testo-sala text-b58-charcoal underline print:hidden"
          >
            Torna a ×1
          </button>
          <p className="w-full testo-sala text-b58-terracotta-dark-testo">
            Nei passaggi cambiano solo le quantità in grassetto; note e «originale» non cambiano. Tempi, temperature e «q.b.»
            restano uguali.
          </p>
        </div>
      )}
    </div>
  );
}
