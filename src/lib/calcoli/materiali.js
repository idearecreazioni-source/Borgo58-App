// Quanto materiale è stato ritirato su ogni voce del piano. Chi non ha un
// valore scritto si conta a parte: una somma che lo ignora sembrerebbe giusta.
export function materialiPerVoce(materiali) {
  const per = new Map();
  for (const m of materiali ?? []) {
    const chiave = m.piano_voce_id ?? null;
    const t = per.get(chiave) ?? { totale: 0, senzaValore: 0, quanti: 0 };
    t.quanti += 1;
    if (m.importo_ivato === null || m.importo_ivato === undefined) t.senzaValore += 1;
    else t.totale = Math.round((t.totale + Number(m.importo_ivato)) * 100) / 100;
    per.set(chiave, t);
  }
  return per;
}

/** La somma di più voci (una voce divisa conta anche le sue sottovoci). */
export function sommaMateriali(per, ids) {
  const tot = { totale: 0, senzaValore: 0, quanti: 0 };
  for (const id of ids) {
    const t = per.get(id);
    if (!t) continue;
    tot.totale = Math.round((tot.totale + t.totale) * 100) / 100;
    tot.senzaValore += t.senzaValore;
    tot.quanti += t.quanti;
  }
  return tot;
}
