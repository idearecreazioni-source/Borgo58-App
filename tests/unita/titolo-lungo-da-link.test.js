import { describe, expect, it } from "vitest";
import { bozzaDaRicettaLetta } from "../../src/lib/calcoli/ricettaDaLink";

describe("una ricetta dal link col titolo lungo", () => {
  it("tiene il titolo della pagina e non dichiara che manca", () => {
    const titolo = "Antipasto Di Zucca Caramellizzata Con Crema Cacio E Pepe, Pancetta Croccante E Pesto Di Mandorle";
    const c = bozzaDaRicettaLetta(
      { titolo, porzioni: "4", ingredienti: ["1 zucca"], passaggi: ["Cuoci la zucca."] },
      "https://clove.kitchen/recipes/x"
    );
    expect(c.bozza.titolo).toBe(titolo);
    expect(c.bozza.buchi_dichiarati.join(" ")).not.toMatch(/titolo/);
    expect(c.ingredienti).toHaveLength(1);
  });
});
