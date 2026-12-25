import { describe, expect, it } from "vitest";
import { materialiPerVoce, sommaMateriali } from "../../src/lib/calcoli/materiali";

describe("materiale ritirato per voce", () => {
  const righe = [
    { piano_voce_id: "a", importo_ivato: "100.10" },
    { piano_voce_id: "a", importo_ivato: "0.20" },
    { piano_voce_id: "a", importo_ivato: null },
    { piano_voce_id: "b", importo_ivato: 5 },
    { piano_voce_id: null, importo_ivato: 7 },
  ];

  it("somma per voce e conta a parte chi non ha un valore", () => {
    const per = materialiPerVoce(righe);
    expect(per.get("a")).toEqual({ totale: 100.3, senzaValore: 1, quanti: 3 });
    expect(per.get(null).totale).toBe(7);
  });

  it("una voce divisa somma anche le sottovoci", () => {
    expect(sommaMateriali(materialiPerVoce(righe), ["a", "b", "c"])).toEqual({ totale: 105.3, senzaValore: 1, quanti: 4 });
  });
});
