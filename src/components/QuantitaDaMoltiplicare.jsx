import { cambiaSegno, quantitaDelPasso } from "../lib/calcoli/quantitaNeiPassi";

/** Sotto un passaggio: si toccano le quantità che devono seguire il moltiplicatore. */
export default function QuantitaDaMoltiplicare({ testo, onCambia }) {
  const trovate = quantitaDelPasso(testo);
  if (!trovate.length) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 testo-sala text-b58-charcoal-soft">
      <span>Si moltiplica (tocca):</span>
      {trovate.map((q) => (
        <button
          key={q.inizio}
          type="button"
          aria-pressed={q.segnata}
          onClick={() => onCambia(cambiaSegno(testo, q))}
          className={`tocco-bottone rounded-lg border px-3 text-left ${
            q.segnata ? "border-transparent bg-b58-inverso text-b58-sul-colore" : "border-b58-charcoal/20"
          }`}
        >
          <span className="font-medium">{q.detto}</span>
          <span className="block opacity-80">
            …{q.prima}
            {q.detto}
            {q.dopo}…
          </span>
        </button>
      ))}
    </div>
  );
}
