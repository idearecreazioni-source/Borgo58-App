// La ricerca nel Ricettario: per nome o per ingrediente, anche dentro le
// preparazioni usate nel piatto (02/01/2027).

const piatto = (t) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

/** ricetta → le parole che contiene, comprese quelle delle sue preparazioni. */
export function indiceIngredienti({ collegate = [], nomi = [], daCollegare = [] } = {}) {
  const parole = new Map();
  const dentro = new Map();
  const metti = (mappa, chiave, valore) => {
    if (!valore) return;
    if (!mappa.has(chiave)) mappa.set(chiave, []);
    mappa.get(chiave).push(valore);
  };
  for (const r of collegate) {
    metti(dentro, r.recipe_id, r.component_recipe_id);
  }
  for (const r of nomi) metti(parole, r.recipe_id, piatto(r.ingredient_name));
  for (const r of daCollegare) metti(parole, r.recipe_id, piatto(r.nome));
  return (id) => {
    const viste = new Set();
    const tutte = [];
    const scendi = (x) => {
      if (viste.has(x)) return;
      viste.add(x);
      tutte.push(...(parole.get(x) ?? []));
      (dentro.get(x) ?? []).forEach(scendi);
    };
    scendi(id);
    return tutte;
  };
}

export function corrisponde(ricetta, cercato, parole) {
  const t = piatto(cercato);
  return !t || piatto(ricetta.name).includes(t) || (parole?.(ricetta.id) ?? []).some((p) => p.includes(t));
}

/** La voce scelta e tutto ciò che ha sotto, per nome (il nome è unico nella categoria). */
export function nomiSotto(albero, nome) {
  const radice = albero.find((s) => s.nome === nome);
  if (!radice) return new Set();
  const ids = new Set([radice.id]);
  for (const s of albero) if (ids.has(s.madre)) ids.add(s.id);
  return new Set(albero.filter((s) => ids.has(s.id)).map((s) => s.nome));
}

/** Le categorie da offrire nel filtro: quelle del proprio elenco, più quelle ancora usate lì. */
export function categorieDelFiltro(categorie, tipo, ricette, scelta) {
  const per = tipo === "preparazione" ? "preparazioni" : "piatti";
  const usate = new Set(ricette.map((r) => r.category));
  return categorie.filter((c) => c.value === scelta || usate.has(c.value) || (c.attiva && (c.per ?? "piatti") === per));
}
