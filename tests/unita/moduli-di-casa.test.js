import { describe, it, expect } from "vitest";
import { VOCI_DI_CASA } from "../../src/data/modules";

describe("il menu di Casa", () => {
  it("ha le quattro voci approvate, nell'ordine", () => {
    expect(VOCI_DI_CASA.map((v) => v.nome)).toEqual(["Conti", "MEMO", "Scadenze", "Documenti"]);
  });
});
