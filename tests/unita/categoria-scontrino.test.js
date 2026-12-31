import { describe, expect, it } from "vitest";
import { proponiCategoria } from "../../src/lib/calcoli/categoriaScontrino";

const storia = [
  { negozio: "Bottega Rossi", categoria: "Casa e bollette" },
  { negozio: "Bottega Rossi", categoria: "Spesa" },
];

describe("La categoria proposta per uno scontrino", () => {
  it("il negozio già visto prende l'ultima categoria usata", () => {
    expect(proponiCategoria({ controparte: "BOTTEGA  ROSSI.", descrizione: "farmaci" }, storia)).toBe("Casa e bollette");
  });

  it("un negozio nuovo si legge dalle parole", () => {
    expect(proponiCategoria({ controparte: "Stazione X", descrizione: "gasolio" }, storia)).toBe("Auto");
    expect(proponiCategoria({ controparte: "Farmacia Verdi" })).toBe("Salute");
    expect(proponiCategoria({ controparte: "Supermercato Y", descrizione: "detersivi" })).toBe("Spesa");
  });

  it("nel dubbio non propone", () => {
    expect(proponiCategoria({ controparte: "Negozio", descrizione: "regalo" })).toBe("");
    expect(proponiCategoria({ descrizione: "pane e benzina" })).toBe("");
    expect(proponiCategoria({ controparte: "Barbiere" })).toBe("");
    expect(proponiCategoria({})).toBe("");
  });
});
