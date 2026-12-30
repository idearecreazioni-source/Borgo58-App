// La scheda di una modifica di MEMO, in righe da leggere. Niente codici: solo «campo: prima → dopo».

import { nomeCampo, nomeTavola } from "./nomiInItaliano";

// Una data del database («2027-01-08») si legge «8 gennaio 2027».
// Solo nei campi che sono date: un lotto o un titolo scritto così resta com'è. E un giorno che non esiste non si aggiusta.
const CAMPO_DATA = /(^|_)date$|^(p_)?(data(_(contabile|valuta|documento|evento))?|valid_from|valid_to|valido_fino_al|scade_il|dal|al)$/;
const dataVera = (v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};
const data = (v) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${v}T00:00:00Z`));

function valore(v, chiave = "") {
  if (v === null || v === undefined || v === "") return "vuoto";
  if (v === true) return "sì";
  if (v === false) return "no";
  if (typeof v === "object" && !Object.keys(v).length) return "vuoto";
  if (Array.isArray(v)) return v.map((x) => valore(x, chiave)).join("; ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${nomeCampo(k)} ${valore(x, k)}`).join(", ");
  if (typeof v === "string" && CAMPO_DATA.test(chiave) && dataVera(v)) return data(v);
  return String(v);
}

const coppie = (o) => Object.entries(o ?? {}).map(([k, v]) => `${nomeCampo(k)}: ${valore(v, k)}`);

// Che cosa parte davvero, detto dal server e non dal testo di MEMO.
export function cosaSiFa(scheda) {
  const { tipo, nome: cosa, cosa_fa, righe_toccate } = scheda ?? {};
  if (tipo === "operazione") return `Operazione del gestionale: ${nomeCampo(cosa)}${cosa_fa ? `. ${cosa_fa}` : ""}`;
  const verbo = { inserisci: "Si aggiunge in", modifica: "Si modifica", cancella: "Si cancella da" }[tipo] ?? "Si tocca";
  return `${verbo} «${nomeTavola(cosa)}»${righe_toccate ? `, righe: ${righe_toccate}` : ""}`;
}

export function righeDellaScheda(scheda) {
  const { tipo, dettagli } = scheda ?? {};
  if (tipo === "modifica") {
    return (dettagli ?? []).flatMap((r) =>
      Object.entries(r.cambia ?? {}).map(([k, c]) => `${r.riga} — ${nomeCampo(k)}: ${valore(c.prima, k)} → ${valore(c.dopo, k)}`));
  }
  if (tipo === "cancella") {
    return (dettagli ?? []).map((r) => `Si cancella: ${coppie(r).filter((c) => !c.startsWith("id:")).join(" · ")}`);
  }
  return coppie(dettagli);
}
