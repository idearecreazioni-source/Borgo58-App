// QUALE CATEGORIA PROPORRE PER UNO SCONTRINO DI CASA (30/12/2026).
//
// Prima il negozio: quella usata l'ultima volta. Se il negozio è nuovo, le
// parole di ciò che si è comprato. Se le parole indicano due categorie, o
// nessuna, non si propone niente: la sceglie chi registra.

import { CATEGORIE_USCITA } from "./contiDiCasa";

const pulisci = (testo) =>
  String(testo ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// `\b` in testa e non in coda: «farmaci» vale per «farmacia». Le parole corte
// vogliono tutte e due, o «gas» prenderebbe «gasolio».
const PAROLE = {
  Spesa: /\b(supermercat|alimentar|panific|macelleri|pescheri|salumeri|frutt|verdur|eurospin|lidl|conad|despar|pane\b|coop\b|md\b|deco\b)/,
  "Casa e bollette": /\b(ferrament|bollett|enel\b|luce\b|gas\b|lampadin|idraulic|elettricist)/,
  Auto: /\b(gasolio|benzina|carburant|distributore|officina|gommista|autolavaggio|parcheggi)/,
  Salute: /\b(farmac|parafarmac|medicin|dentist|ticket sanitari|analisi cliniche|visita medica)/,
  Svago: /\b(ristorante|pizzeria|cinema|gelat|teatro|bar\b)/,
  Tasse: /\b(f24\b|tribut|tari\b|imu\b|bollo\b)/,
};

/**
 * @param spesa  la spesa da registrare (controparte, descrizione)
 * @param storia [{ negozio, categoria }] delle spese già registrate, dalla più recente
 * @returns {string} una categoria di casa, oppure "" se non è sicura
 */
export function proponiCategoria(spesa, storia = []) {
  const negozio = pulisci(spesa?.controparte);
  if (negozio) {
    const ultima = storia.find((s) => pulisci(s.negozio) === negozio && CATEGORIE_USCITA.includes(s.categoria));
    if (ultima) return ultima.categoria;
  }
  const testo = pulisci(`${spesa?.controparte ?? ""} ${spesa?.descrizione ?? ""}`);
  const trovate = Object.keys(PAROLE).filter((c) => PAROLE[c].test(testo));
  return trovate.length === 1 ? trovate[0] : "";
}
