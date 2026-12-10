import { describe, expect, it } from "vitest";
import { righeDalConto, totaliFattura, xmlFattura } from "../../src/lib/calcoli/fattureEmesse";
import { CONTO, DITTA, SOCIETA } from "./fattura-xml-dati.js";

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

  it("il file per lo SdI accetta la riga dello sconto e fa il pagato", () => {
    const { righe } = righeDalConto(conto, 0, 90);
    const esito = xmlFattura({ fattura: CONTO, righe, societa: SOCIETA, cliente: DITTA, progressivo: "00001" });
    expect(esito.errori).toEqual([]);
    expect(esito.xml).toContain("<ImportoTotaleDocumento>90.00</ImportoTotaleDocumento>");
    expect(esito.xml).toMatch(/<PrezzoTotale>-9\.\d+<\/PrezzoTotale>/);
  });

  it("senza sconto non aggiunge righe", () => {
    expect(righeDalConto(conto, 0, 100).righe).toHaveLength(1);
    expect(righeDalConto(conto, 0).totale).toBe(100);
  });
});
