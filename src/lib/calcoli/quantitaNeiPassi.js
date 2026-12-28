import { numeroDose, scala } from "./moltiplicatore";

// I NUMERI DENTRO I PASSAGGI (passo 5, 28/12/2026).
//
// Cambia col moltiplicatore SOLO quello che è segnato fra parentesi quadre,
// «versa [750 g] di succo»: indovinare quali numeri moltiplicare vorrebbe dire
// triplicare anche «cubetti da 20 g» o «90 g per kg».

const NUMERO = String.raw`\d+(?:\.\d{3})*(?:,\d+)?`;
const SEGNO = /\[([^[\]\n]{1,40})\]/g;
// Dentro il segno: un numero (o un intervallo) e, se c'è, di che cosa.
const DENTRO = new RegExp(String.raw`^\s*(${NUMERO})(\s*[-–]\s*(${NUMERO}))?(\s*[^\d\s][^\d]*)?$`);
// Tempi, temperature e misure non si moltiplicano nemmeno se segnati.
const FISSE = /^\s*(?:°|h\b|ore?\b|min|sec|cm\b|mm\b|gradi|giorn)/i;

const inNumero = (t) => Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", "."));

/** Il testo a pezzi: `cambiata` vale per le quantità moltiplicate. */
export function pezziPasso(testo, fattore = 1) {
  const sorgente = String(testo ?? "");
  const pezzi = [];
  let da = 0;
  for (const m of sorgente.matchAll(SEGNO)) {
    const q = DENTRO.exec(m[1]);
    if (!q) continue;
    const [, primo, intervallo, secondo, unita = ""] = q;
    let detto = m[1];
    const cambiata = fattore !== 1 && !FISSE.test(unita);
    if (cambiata) {
      const per = (t) => numeroDose(scala(inNumero(t), fattore));
      detto = per(primo) + (intervallo ? `–${per(secondo)}` : "") + unita;
    }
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

// La proposta: solo pesi e volumi, e non dove il numero è una misura fissa.
const DA_SEGNARE = new RegExp(
  String.raw`(?<![\[\d.,])(${NUMERO}(?:\s*[-–]\s*${NUMERO})?\s*(?:kg|grammi|gr|g|ml|cl|litri|litro|l))(?![\p{L}\d\]'’/])`,
  "giu"
);

/** Mette il segno alle quantità riconosciute; quelle già segnate restano. */
export function segnaQuantita(testo) {
  return String(testo ?? "")
    .split(/(\[[^[\]\n]*\])/)
    .map((pezzo) =>
      pezzo.startsWith("[")
        ? pezzo
        : pezzo.replace(DA_SEGNARE, (tutto, q, dove, intero) => {
            const prima = intero.slice(0, dove);
            const dopo = intero.slice(dove + tutto.length);
            const fissa = /\b(da|di circa|ogni)\s*$/i.test(prima) || /^\s*(per|a porzione|l['’]un|ciascun|ogni|al )/i.test(dopo);
            return fissa ? tutto : `[${q}]`;
          })
    )
    .join("");
}
