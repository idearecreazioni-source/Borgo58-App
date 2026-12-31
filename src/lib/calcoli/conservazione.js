// La conservazione a tre temperature (31/12/2026). Si legge da
// `recipes.conservazione_gradi`: per ogni temperatura «si» (quanto e come),
// «no» (perché), oppure niente. Il piatto può dire solo «si fa al momento».

export const TEMPERATURE = [
  { chiave: "positivo", titolo: "Positivo, 0–3 °C" },
  { chiave: "negativo", titolo: "Negativo, −18 °C" },
  { chiave: "ambiente", titolo: "Temperatura ambiente" },
];

const scritto = (t) => String(t ?? "").trim();

/** Quello che c'è da dire per una temperatura, o `null` se non è detto. */
export function voceGrado(grado) {
  // Conta solo quello della scelta fatta: il «perché no» e il «come» sono due
  // caselle diverse, così cambiando idea non si perde e non si mescola niente.
  if (grado?.stato === "no") return { no: true, quanto: "", come: scritto(grado.perche) };
  if (grado?.stato === "si") return { no: false, quanto: scritto(grado.durata), come: scritto(grado.come) };
  return null;
}

export const momentoDi = (ricetta) => scritto(ricetta?.conservazione_gradi?.momento);

export const haGradi = (ricetta) => TEMPERATURE.some((t) => voceGrado(ricetta?.conservazione_gradi?.[t.chiave]));

/** C'è qualcosa da mettere nella tabella di stampa? */
export const haConservazione = (ricetta) =>
  haGradi(ricetta) || Boolean(momentoDi(ricetta) || scritto(ricetta?.conservazione) || scritto(ricetta?.rigenerazione));

/**
 * I gradi dopo una modifica: `chiave` è una temperatura (con `dati` parziali)
 * oppure «momento» (testo). Quello che resta vuoto sparisce; tutto vuoto = null.
 */
export function gradiDopo(gradi, chiave, dati) {
  const nuovo = { ...(gradi ?? {}) };
  if (chiave === "momento") {
    if (scritto(dati)) nuovo.momento = scritto(dati);
    else delete nuovo.momento;
  } else {
    const grado = { ...nuovo[chiave], ...dati };
    for (const [k, v] of Object.entries(grado)) if (!scritto(v)) delete grado[k];
    if (Object.keys(grado).length) nuovo[chiave] = grado;
    else delete nuovo[chiave];
  }
  return Object.keys(nuovo).length ? nuovo : null;
}
