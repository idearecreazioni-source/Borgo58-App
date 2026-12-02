import { describe, expect, it } from "vitest";
import { ambienteDa, scontoIncassoAcceso, RIFERIMENTO_PRODUZIONE, RIFERIMENTO_PROVA } from "../../src/lib/ambiente";

const su = (rif, dichiarato) => scontoIncassoAcceso(ambienteDa(`https://${rif}.supabase.co`, dichiarato));

describe("interruttore dello sconto all'incasso", () => {
  it("spento sul locale vero, anche se dichiarato casa", () => {
    expect(su(RIFERIMENTO_PRODUZIONE)).toBe(false);
    expect(su(RIFERIMENTO_PRODUZIONE, "casa")).toBe(false);
  });
  it("spento a Casa, acceso su Prova", () => {
    expect(scontoIncassoAcceso(ambienteDa("https://pc.esempio.ts.net:8443", "casa"))).toBe(false);
    expect(su(RIFERIMENTO_PROVA)).toBe(true);
  });
});
