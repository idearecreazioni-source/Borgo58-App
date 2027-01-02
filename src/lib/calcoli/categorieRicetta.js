import { RECIPE_CATEGORIES } from "../constants";
import { SEZIONI_DEL_MENU } from "./sezioniMenu";

// Le regole sulle categorie del Ricettario, in un posto solo.

const PLURALI = { antipasto: "Antipasti", primo: "Primi", secondo: "Secondi", dolce: "Dolci" };

export const CATEGORIE_DI_PARTENZA = RECIPE_CATEGORIES.map((c) => ({
  ...c,
  attiva: true,
  per: "piatti",
  inMenu: SEZIONI_DEL_MENU.includes(c.value),
}));

export const voceCategoria = (r) => ({ value: r.codice, label: r.nome, attiva: r.attiva, inMenu: r.in_menu, per: r.per ?? "piatti" });

/** L'elenco giusto per quel che si sta scrivendo: preparazione o piatto. */
export const elencoDi = (tipo) => (tipo === "preparazione" ? "preparazioni" : "piatti");

/** Quelle da offrire in una scelta: le accese del suo elenco, più quella già scelta. */
export const daScegliere = (categorie, scelta, tipo) =>
  categorie.filter((c) => c.value === scelta || (c.attiva && (!tipo || (c.per ?? "piatti") === elencoDi(tipo))));

/** Le sezioni di un menu e del foglio stampato, nell'ordine scelto. */
export const sezioniDelMenu = (categorie) =>
  categorie.filter((c) => c.inMenu).map((c) => ({ category: c.value, value: c.value, label: PLURALI[c.value] ?? c.label }));

/** Le voci di una categoria, ad albero: ogni madre seguita dalle sue, col livello. */
export function alberoDi(sottocategorie, categoria) {
  const sue = sottocategorie.filter((s) => s.categoria === categoria);
  const ids = new Set(sue.map((s) => s.id));
  const figlie = (madre, livello) =>
    sue
      .filter((s) => (ids.has(s.madre) ? s.madre : null) === madre)
      .flatMap((s) => [{ ...s, livello }, ...figlie(s.id, livello + 1)]);
  return figlie(null, 0);
}

/** Quelle da offrire: una voce nascosta nasconde anche ciò che ha sotto, tranne quella già scelta. */
export function sottocategorieDi(sottocategorie, categoria, scelta) {
  const nascoste = new Set();
  return alberoDi(sottocategorie, categoria).filter((s) => {
    const nascosta = !s.attiva || nascoste.has(s.madre);
    if (nascosta) nascoste.add(s.id);
    return !nascosta || s.nome === scelta;
  });
}

/** Il nome come si legge in un menu a tendina: rientrato quanto il suo livello. */
export const rientrata = (s) => `${"— ".repeat(s.livello ?? 0)}${s.nome}`;
