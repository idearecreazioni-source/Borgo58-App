// IL MOLTIPLICATORE DELLE DOSI (27/12/2026). Calcola e basta: non salva niente.
// Tempi, temperature, «q.b.» e i numeri scritti nei passaggi non si toccano.

/** La quantità moltiplicata, arrotondata come si pesa in cucina. */
export function scala(q, fattore = 1) {
  if (q == null || q === "" || fattore === 1) return q;
  const n = Number(q) * fattore;
  if (!Number.isFinite(n)) return q;
  return n >= 100 ? Math.round(n) : Number(n.toPrecision(3));
}

export const numeroDose = (n) => Number(n).toLocaleString("it-IT", { maximumFractionDigits: 3 });

/**
 * Di quante volte, se di una cosa che oggi vale `base` ne voglio `scritto`.
 * `null` se non è un numero maggiore di zero: non si indovina. In italiano
 * «1.500» è millecinquecento.
 */
export function fattoreDa(scritto, base) {
  let testo = String(scritto ?? "").trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(testo)) testo = testo.replace(/\./g, "");
  const n = Number(testo.replace(",", "."));
  return n > 0 && Number.isFinite(n) && Number(base) > 0 ? n / Number(base) : null;
}
