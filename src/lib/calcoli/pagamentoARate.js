// «Pagata a rate» — 24/12/2026 (es. Klarna con la carta aziendale).
//
// Ha pagato un finanziatore al fornitore; la società lo rimborsa a rate.
// Le rate sono uscite di prima nota e sommano FATTURA + COSTO EXTRA
// (177,50 + 8,54 = 186,04): la fattura non scrive anche l'uscita unica,
// quindi la spesa è contata una volta sola. Il database rifiuta rate che
// non tornano; qui c'è la stessa regola, per dirlo PRIMA di premere.
//
// ⚠️ Tutto in CENTESIMI interi: 31,00 × 6 non deve diventare 185,99999.

export const SCELTA_A_RATE = "a_rate";
export const RATE_MIN = 2;
export const RATE_MAX = 60;

const aCentesimi = (euro) => Math.round(Number(euro) * 100);
const daCentesimi = (c) => c / 100;

/** Una data AAAA-MM-GG spostata di `mesi` mesi, senza scivolare al mese dopo
 *  (31 gennaio + 1 mese = 28 febbraio, non 3 marzo). */
export function aggiungiMesi(data, mesi) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data ?? "");
  if (!m) return "";
  const anno = Number(m[1]);
  const mese0 = Number(m[2]) - 1 + mesi;
  const giorno = Number(m[3]);
  const annoFinale = anno + Math.floor(mese0 / 12);
  const meseFinale = ((mese0 % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(annoFinale, meseFinale + 1, 0)).getUTCDate();
  const gg = Math.min(giorno, ultimo);
  return `${annoFinale}-${String(meseFinale + 1).padStart(2, "0")}-${String(gg).padStart(2, "0")}`;
}

/**
 * Le rate di partenza: uguali fra loro, una al mese dalla prima data; i
 * centesimi che avanzano vanno sull'ULTIMA (186,04 in 6 → 31,00 ×5 e 31,04).
 * Alessio le può correggere a mano: questa è solo la proposta.
 * Ritorna [] se i dati non bastano.
 */
export function proponiRate({ dovuto, costoExtra = 0, numeroRate, primaData }) {
  const n = Number(numeroRate);
  if (!Number.isInteger(n) || n < RATE_MIN || n > RATE_MAX) return [];
  const totale = aCentesimi(dovuto) + aCentesimi(costoExtra || 0);
  if (!Number.isFinite(totale) || totale <= 0 || !primaData) return [];
  const base = Math.floor(totale / n);
  const resto = totale - base * n;
  return Array.from({ length: n }, (_, i) => ({
    data: aggiungiMesi(primaData, i),
    importo: daCentesimi(i === n - 1 ? base + resto : base).toFixed(2),
  }));
}

/**
 * Le rate tornano? Ritorna { somma, atteso, differenza, ok, problema }.
 * `problema` è la frase da mostrare (null se va bene). `differenza` è
 * atteso − somma: positiva = mancano soldi, negativa = ce ne sono troppi.
 */
export function controllaRate({ rate, dovuto, costoExtra = 0 }) {
  const lista = rate ?? [];
  const atteso = aCentesimi(dovuto) + aCentesimi(costoExtra || 0);
  let somma = 0;
  let incomplete = false;
  for (const r of lista) {
    const c = aCentesimi(r.importo);
    if (!r.data || !Number.isFinite(c) || c <= 0) incomplete = true;
    else somma += c;
  }
  const differenza = atteso - somma;
  let problema = null;
  if (lista.length < RATE_MIN || lista.length > RATE_MAX) {
    problema = `Servono da ${RATE_MIN} a ${RATE_MAX} rate.`;
  } else if (incomplete) {
    problema = "Ogni rata ha bisogno di una data e di un importo maggiore di zero.";
  } else if (differenza !== 0) {
    problema = differenza > 0
      ? `Le rate sono ${formatoEuro(differenza)} meno del dovuto.`
      : `Le rate sono ${formatoEuro(-differenza)} più del dovuto.`;
  }
  return {
    somma: daCentesimi(somma),
    atteso: daCentesimi(atteso),
    differenza: daCentesimi(differenza),
    ok: problema === null,
    problema,
  };
}

function formatoEuro(centesimi) {
  return `${(centesimi / 100).toFixed(2).replace(".", ",")} €`;
}

/** La fattura risulta pagata a rate? */
export function eFatturaPagataARate(fattura) {
  return fattura?.status === "pagata" && fattura?.payment_method === SCELTA_A_RATE;
}
