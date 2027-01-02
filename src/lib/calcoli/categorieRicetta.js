import { RECIPE_CATEGORIES } from "../constants";
import { SEZIONI_DEL_MENU } from "./sezioniMenu";

// Le regole sulle categorie del Ricettario, in un posto solo.

const PLURALI = { antipasto: "Antipasti", primo: "Primi", secondo: "Secondi", dolce: "Dolci" };

export const CATEGORIE_DI_PARTENZA = RECIPE_CATEGORIES.map((c) => ({
  ...c,
  attiva: true,
  inMenu: SEZIONI_DEL_MENU.includes(c.value),
}));

export const voceCategoria = (r) => ({ value: r.codice, label: r.nome, attiva: r.attiva, inMenu: r.in_menu });

/** Quelle da offrire in una scelta: le accese, più quella già scelta. */
export const daScegliere = (categorie, scelta) => categorie.filter((c) => c.attiva || c.value === scelta);

/** Le sezioni di un menu e del foglio stampato, nell'ordine scelto. */
export const sezioniDelMenu = (categorie) =>
  categorie.filter((c) => c.inMenu).map((c) => ({ category: c.value, value: c.value, label: PLURALI[c.value] ?? c.label }));

export const sottocategorieDi = (sottocategorie, categoria, scelta) =>
  sottocategorie.filter((s) => s.categoria === categoria && (s.attiva || s.nome === scelta));
