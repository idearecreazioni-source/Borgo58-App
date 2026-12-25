import { describe, expect, it } from "vitest";
import { MODULES, NASCOSTI_A_CASA, moduliNelMenu } from "../../src/data/modules";

// Su Casa il menu mostra solo quello che serve ai soldi di casa (25/12/2026).
describe("il menu su Casa", () => {
  it("restano agenda, cassa, MEMO e documenti", () => {
    expect(moduliNelMenu("casa").map((m) => m.id)).toEqual([
      "agenda",
      "cassa-prima-nota",
      "assistente-ai",
      "archivio-documenti",
    ]);
  });

  it("ogni nome nascosto esiste davvero fra i moduli", () => {
    const ids = MODULES.map((m) => m.id);
    expect(NASCOSTI_A_CASA.filter((id) => !ids.includes(id))).toEqual([]);
  });

  it("🔴 nel gestionale vero e su Prova non si nasconde niente", () => {
    for (const genere of ["produzione", "prova", undefined]) {
      expect(moduliNelMenu(genere)).toEqual(MODULES);
    }
  });
});
