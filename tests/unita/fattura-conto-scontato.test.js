import { describe, expect, it } from "vitest";
import { righeDalConto, totaliFattura } from "../../src/lib/calcoli/fattureEmesse";

// Revisione del 9/12, punto 11. Dati inventati.
const conto = {
  items: [{ quantity: 2, unit_price: 50, sent_at: "2027-01-15T20:00:00Z", recipe: { name: "Piatto" } }],
  coperti: 0,
  coperto_unit_price: 0,
  tavoli: [],
};

describe("fattura dal conto di un tavolo scontato", () => {
  it("fa il totale pagato, con lo sconto in una riga sua", () => {
    const { righe, totale } = righeDalConto(conto, 0, 90);
    expect(totale).toBe(90);
    expect(righe.at(-1)).toMatchObject({ descrizione: "Sconto", prezzo_unitario: -10 });
    expect(totaliFattura(righe, { prezziIvati: true }).totale).toBe(90);
  });

  it("senza sconto non aggiunge righe", () => {
    expect(righeDalConto(conto, 0, 100).righe).toHaveLength(1);
    expect(righeDalConto(conto, 0).totale).toBe(100);
  });
});
