import { pezziPasso } from "../lib/calcoli/quantitaNeiPassi";

/** Il testo di un passaggio: senza parentesi, con le quantità moltiplicate in grassetto. */
export default function TestoPasso({ testo, fattore = 1 }) {
  return pezziPasso(testo, fattore).map((p, i) =>
    p.cambiata ? (
      <strong key={i} className="text-b58-ambra-dark-testo">
        {p.testo}
      </strong>
    ) : (
      p.testo
    )
  );
}
