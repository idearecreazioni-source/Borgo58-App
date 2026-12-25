// Tanti link di ricette insieme: trovarli in un testo incollato (anche tutto
// un file con altro dentro) e riconoscere quelli già importati, che non si
// rileggono e non si pagano.

// Circa 1,8 centesimi di assistente a ricetta: è una stima, detta come tale.
export const COSTO_STIMATO_A_RICETTA = 0.018;

/** Lo stesso indirizzo scritto in due modi dà la stessa chiave. */
export function chiaveLink(grezzo) {
  const testo = String(grezzo ?? "").trim();
  if (!testo) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(testo) ? testo : `https://${testo}`);
    const sito = u.hostname.toLowerCase().replace(/^www\./, "");
    // Senza parametri: la funzione online li toglie prima di salvare
    // l'indirizzo, e tenerli farebbe rileggere (e ripagare) un link già preso.
    return `${sito}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null; // tace: non è un indirizzo, quindi non è un link da importare
  }
}

/** I link di Clove dentro un testo qualsiasi, una volta ciascuno. */
export function estraiLink(testo) {
  const trovati = new Map();
  const re = /(?:https?:\/\/)?(?<![\w.@-])(?:www\.)?clove\.kitchen\/[^\s<>"'|,;]+/gi;
  // Niente lettere, punti o trattini subito prima: «finto-clove.kitchen» non è Clove.
  for (const m of String(testo ?? "").matchAll(re)) {
    const pulito = m[0].replace(/[).\]}!?:*_»”’…`]+$/, "");
    // La funzione online accetta solo https.
    const url = `https://${pulito.replace(/^https?:\/\//i, "")}`;
    const chiave = chiaveLink(url);
    if (chiave && chiave !== "clove.kitchen" && !trovati.has(chiave)) trovati.set(chiave, { url, chiave });
  }
  return [...trovati.values()];
}

// Quello che si è letto in questa visita del gestionale: resta anche se si
// cambia pagina e si torna, prima che l'elenco delle bozze sia riletto.
export const memoriaImport = { presi: new Set(), gesti: new Map() };

/** Divide i link fra quelli da leggere e quelli che sono già bozze. */
export function separaGiaImportati(link, bozze) {
  const presenti = new Set((bozze ?? []).map((b) => chiaveLink(b.origine_riferimento)).filter(Boolean));
  for (const chiave of memoriaImport.presi) presenti.add(chiave);
  return {
    nuovi: link.filter((l) => !presenti.has(l.chiave)),
    giaImportati: link.filter((l) => presenti.has(l.chiave)),
  };
}
