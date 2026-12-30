export const NOTE_PREPARAZIONE = [
  { campo: "resa_nota", titolo: "Resa" },
  { campo: "conservazione", titolo: "Conservazione" },
  { campo: "rigenerazione", titolo: "Rigenerazione" },
  { campo: "buste", titolo: "Buste" },
  { campo: "produzione_grande", titolo: "Produzione in grande" },
];

/** Il peso scritto a mano: vuoto = nessuno, «75,5» vale, il resto si rifiuta. */
export function pesoDalCampo(testo) {
  const t = String(testo ?? "").trim().replace(",", ".");
  if (!t) return { valore: null };
  const n = Number(t);
  return /^\d+(\.\d+)?$/.test(t) && n > 0 && n < 100000 ? { valore: n } : { errore: "Scrivi i grammi, per esempio 75." };
}
