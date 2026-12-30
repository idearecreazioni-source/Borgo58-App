// La scheda di una modifica di MEMO, in righe da leggere. Niente codici: solo «campo: prima → dopo».

const nome = (chiave) => String(chiave).replace(/^p_/, "").replaceAll("_", " ");

function valore(v) {
  if (v === null || v === undefined || v === "") return "vuoto";
  if (v === true) return "sì";
  if (v === false) return "no";
  if (Array.isArray(v)) return v.map(valore).join("; ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${nome(k)} ${valore(x)}`).join(", ");
  return String(v);
}

const coppie = (o) => Object.entries(o ?? {}).map(([k, v]) => `${nome(k)}: ${valore(v)}`);

export function righeDellaScheda(scheda) {
  const { tipo, dettagli } = scheda ?? {};
  if (tipo === "modifica") {
    return (dettagli ?? []).flatMap((r) =>
      Object.entries(r.cambia ?? {}).map(([k, c]) => `${r.riga} — ${nome(k)}: ${valore(c.prima)} → ${valore(c.dopo)}`));
  }
  if (tipo === "cancella") {
    return (dettagli ?? []).map((r) => `Si cancella: ${coppie(r).filter((c) => !c.startsWith("id:")).join(" · ")}`);
  }
  return coppie(dettagli);
}
