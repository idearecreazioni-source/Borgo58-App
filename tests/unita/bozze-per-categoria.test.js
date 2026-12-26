import { describe, expect, it } from "vitest";
import { raggruppaPerCategoria } from "../../src/lib/calcoli/archivioRicette";
import { RECIPE_CATEGORIES } from "../../src/lib/constants";

describe("bozze raggruppate per categoria", () => {
  it("titoli in ordine alfabetico, gruppi vuoti assenti, senza categoria in fondo", () => {
    const gruppi = raggruppaPerCategoria(
      [
        { titolo: "zuppa", categoria: "primo" },
        { titolo: "Boh", categoria: null },
        { titolo: "Àncora", categoria: "primo" },
        { titolo: "Strana", categoria: "inventata" },
        { titolo: "Crostino", categoria: "antipasto" },
      ],
      RECIPE_CATEGORIES
    );
    expect(gruppi.map((g) => [g.label, g.bozze.map((b) => b.titolo)])).toEqual([
      ["Antipasto", ["Crostino"]],
      ["Primo", ["Àncora", "zuppa"]],
      ["Senza categoria", ["Boh", "Strana"]],
    ]);
  });
});
