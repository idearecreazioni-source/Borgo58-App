import { describe, expect, it } from "vitest";
import { categorieDelFiltro, corrisponde, indiceIngredienti, nomiSotto } from "../../src/lib/calcoli/ricercaRicette";

const indice = indiceIngredienti({
  collegate: [{ recipe_id: "piatto", component_recipe_id: "salsa" }],
  nomi: [{ recipe_id: "piatto", ingredient_name: "Salsa verde" }],
  daCollegare: [{ recipe_id: "salsa", nome: "Acciughe sott'olio" }],
});

describe("la ricerca nel Ricettario", () => {
  it("trova l'ingrediente dentro la preparazione del piatto, senza badare agli accenti", () => {
    expect(corrisponde({ id: "piatto", name: "Bollito" }, "acciùghe", indice)).toBe(true);
    expect(corrisponde({ id: "piatto", name: "Bollito" }, "salsa", indice)).toBe(true);
    expect(corrisponde({ id: "salsa", name: "Salsa verde" }, "bollito", indice)).toBe(false);
  });

  it("un livello comprende ciò che sta sotto", () => {
    const albero = [
      { id: 1, nome: "Salse", madre: null },
      { id: 2, nome: "Fredde", madre: 1 },
      { id: 3, nome: "Con uova", madre: 2 },
      { id: 4, nome: "Calde", madre: 1 },
    ];
    expect([...nomiSotto(albero, "Fredde")]).toEqual(["Fredde", "Con uova"]);
  });

  it("il filtro mostra il proprio elenco, più le categorie ancora usate", () => {
    const categorie = [
      { value: "secondo", attiva: true, per: "piatti" },
      { value: "dolce", attiva: true, per: "piatti" },
      { value: "salse", attiva: true, per: "preparazioni" },
    ];
    const valori = categorieDelFiltro(categorie, "preparazione", [{ category: "secondo" }], "").map((c) => c.value);
    expect(valori).toEqual(["secondo", "salse"]);
  });
});
