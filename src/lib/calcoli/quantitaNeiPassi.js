import { numeroDose, scala } from "./moltiplicatore";

// I NUMERI DENTRO I PASSAGGI (passo 5, 28/12/2026).
//
// Cambia col moltiplicatore SOLO quello che è segnato fra parentesi quadre,
// «versa [750 g] di succo». Regola di tutto il file: nel dubbio NON si cambia.
// Un numero rimasto fermo si nota, uno moltiplicato per sbaglio finisce in pentola.

const NUMERO = String.raw`\d+(?:[.,]\d+)*`;
// Solo quantità: tempi, gradi, centimetri, percentuali e il resto non sono qui.
const UNITA =
  "kg|g|gr|grammi|ml|cl|l|litri|litro|pz|pezzi|uova|uovo|cucchiai|cucchiaio|cucchiaini|cucchiaino|foglie|spicchi|fette|rametti|bustine|mazzetti";
const DENTRO = new RegExp(String.raw`^\s*(${NUMERO})(?:\s*[-–]\s*(${NUMERO}))?(\s*(?:${UNITA}))?\s*$`, "i");
const SEGNO = /\[([^[\]\n]*)\]/g;

/** «1.500» è millecinquecento; «0.500» e «1.5» sono decimali; il resto non si indovina. */
function inNumero(t) {
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, "").replace(",", "."));
  return Number(t.replace(",", "."));
}

const leggi = (dentro) => {
  const q = DENTRO.exec(dentro);
  if (!q) return null;
  const [, primo, secondo, unita = ""] = q;
  const scritti = [primo, secondo].filter(Boolean);
  // «1.250 kg» può voler dire un chilo e un quarto: coi chili e i litri non si indovina.
  if (/^\s*(kg|l|litri|litro)$/i.test(unita) && scritti.some((n) => /^\d+\.\d{3}$/.test(n) && !n.startsWith("0"))) return null;
  if (scritti.some((n) => /^0\d/.test(n))) return null;
  const numeri = scritti.map(inNumero);
  return numeri.every(Number.isFinite) ? { numeri, unita } : null;
};

/** Il testo a pezzi: `cambiata` vale per le quantità moltiplicate. */
export function pezziPasso(testo, fattore = 1) {
  const sorgente = String(testo ?? "");
  const pezzi = [];
  let da = 0;
  for (const m of sorgente.matchAll(SEGNO)) {
    // Una parentesi senza numeri («[facoltativo]») è testo suo.
    if (!/[\d½¼¾]/.test(m[1])) continue;
    const q = leggi(m[1]);
    const cambiata = fattore !== 1 && q !== null;
    const detto = cambiata ? q.numeri.map((n) => numeroDose(scala(n, fattore))).join("–") + q.unita : m[1];
    pezzi.push({ testo: sorgente.slice(da, m.index) }, { testo: detto, cambiata });
    da = m.index + m[0].length;
  }
  pezzi.push({ testo: sorgente.slice(da) });
  return pezzi.filter((p) => p.testo);
}

export const passoSenzaSegni = (testo) =>
  pezziPasso(testo)
    .map((p) => p.testo)
    .join("");

/** Le parentesi con un numero che il moltiplicatore non sa leggere: si dicono a chi scrive. */
export const segniNonCapiti = (testo) =>
  [...String(testo ?? "").matchAll(SEGNO)].filter((m) => /[\d½¼¾]/.test(m[1]) && !leggi(m[1])).map((m) => m[0]);

// ---- la scelta di chi scrive -------------------------------------------
// Il programma TROVA le quantità (pesi e volumi), non decide quali si
// moltiplicano: «18 g al chilo» o «palline da 30 g» le riconosce solo una persona.
const TROVA = new RegExp(
  String.raw`\[[^[\]\n]*\]|(?<![\d.,/]|\d )${NUMERO}(?:\s*[-–]\s*${NUMERO})?\s*(?:kg|grammi|gr|g|ml|cl|litri|litro|l)(?![\p{L}\d'’/])`,
  "giu"
);

/** Le quantità di un testo, segnate o no, ognuna con le parole che ha intorno. */
export function quantitaDelPasso(testo) {
  const sorgente = String(testo ?? "");
  return [...sorgente.matchAll(TROVA)]
    .map((m) => {
      const segnata = m[0].startsWith("[");
      const detto = segnata ? m[0].slice(1, -1) : m[0];
      const fine = m.index + m[0].length;
      return {
        inizio: m.index,
        fine,
        detto,
        segnata,
        prima: passoSenzaSegni(sorgente.slice(0, m.index)).slice(-18),
        dopo: passoSenzaSegni(sorgente.slice(fine)).slice(0, 18),
      };
    })
    .filter((q) => leggi(q.detto));
}

/** Il testo con quella quantità segnata, o non più segnata. */
export function cambiaSegno(testo, q) {
  const s = String(testo);
  return s.slice(0, q.inizio) + (q.segnata ? q.detto : `[${q.detto}]`) + s.slice(q.fine);
}
