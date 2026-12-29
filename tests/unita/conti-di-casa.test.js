import { describe, it, expect } from "vitest";
import { leggiImporto, riepilogoMese, righeDaMostrare, saldi, chiaveCartaDi, rataDi, riferimentoDi } from "../../src/lib/calcoli/contiDiCasa";
import { dividiInRate, quandoScade } from "../../src/lib/calcoli/rateDiCasa";

let n = 0;
const mov = (direction, amount, mezzo, label, extra = {}) => ({
  id: `m${++n}`,
  direction,
  amount,
  mezzo,
  causale: { label },
  movement_date: "2026-12-10",
  created_at: `2026-12-10T10:00:${String(n).padStart(2, "0")}`,
  ...extra,
});

describe("i conti di casa", () => {
  const stesso = { created_at: "2026-12-11T09:00:00" };
  const movimenti = [
    mov("entrata", 500, "banca", "Saldo iniziale"),
    mov("entrata", 1000, "banca", "Stipendio"),
    mov("uscita", 100, "banca", "Prelievo dal libretto", stesso),
    mov("entrata", 100, "cassa", "Prelievo in contanti", stesso),
    mov("uscita", 30.1, "cassa", "Spesa"),
    mov("uscita", 0.2, "cassa", "Spesa"),
    mov("uscita", 50, "banca", "Auto"),
    mov("uscita", 999, "cassa", "Tasse", { movement_date: "2027-01-05" }),
  ];

  it("saldi senza le righe future, al centesimo", () => {
    expect(saldi(movimenti, "2026-12-26")).toEqual({ contanti: 69.7, libretto: 1350, totale: 1419.7 });
  });

  it("il mese non conta spostamenti e saldo iniziale", () => {
    expect(riepilogoMese(movimenti, "2026-12-26")).toEqual({
      entrate: 1000,
      uscite: 80.3,
      resta: 919.7,
      categorie: [
        { nome: "Auto", totale: 50 },
        { nome: "Spesa", totale: 30.3 },
      ],
    });
  });

  it("uno spostamento è una riga sola e si cancella intero", () => {
    const riga = righeDaMostrare(movimenti).filter((r) => r.spostamento);
    expect(riga).toHaveLength(1);
    expect(riga[0].titolo).toBe("Libretto → contanti");
    expect(riga[0].ids).toEqual([movimenti[2].id, movimenti[3].id]);
  });

  it("legge gli importi scritti all'italiana e rifiuta il resto", () => {
    expect(leggiImporto("12,50")).toBe(12.5);
    expect(leggiImporto("1.234,50")).toBe(1234.5);
    expect(leggiImporto("1.000")).toBe(1000);
    expect(leggiImporto("12.5")).toBe(12.5);
    expect(leggiImporto("0")).toBeNull();
    expect(leggiImporto("-3")).toBeNull();
    expect(leggiImporto("dieci")).toBeNull();
  });
});

describe("Carta del conto corrente", () => {
  const base = { movement_date: "2026-12-10", amount: 25, mezzo: "cassa", created_at: "x", riferimento_pagamento: "cc:a" };
  const coppia = [
    { ...base, id: "b", direction: "entrata", causale: { label: "Dal conto corrente" } },
    { ...base, id: "a", direction: "uscita", causale: { label: "Spesa" } },
  ];

  it("non muove contanti né libretto, ma conta in entrate e uscite", () => {
    expect(saldi(coppia, "2026-12-31")).toEqual({ contanti: 0, libretto: 0, totale: 0 });
    expect(riepilogoMese(coppia, "2026-12-31")).toMatchObject({ entrate: 25, uscite: 25, resta: 0 });
  });

  it("si vede come una riga sola: la spesa", () => {
    const righe = righeDaMostrare(coppia);
    expect(righe).toHaveLength(1);
    expect(righe[0]).toMatchObject({ carta: true, titolo: "Spesa", ids: ["a", "b"] });
  });

  it("se resta solo l'entrata si vede, per poterla cancellare", () => {
    expect(righeDaMostrare([coppia[0]])).toHaveLength(1);
  });

  it("il riferimento tiene insieme carta e rata", () => {
    const m = { riferimento_pagamento: riferimentoDi({ carta: "a", rata: "r" }) };
    expect([chiaveCartaDi(m), rataDi(m)]).toEqual(["cc:a", "r"]);
  });
});

describe("Rate", () => {
  it("i centesimi che avanzano vanno sull'ultima", () => {
    const rate = dividiInRate({ nome: "Gas", totale: 100, quante: 3, prima: "2027-01-10" });
    expect(rate.map((r) => r.importo)).toEqual([33.33, 33.33, 33.34]);
  });

  it("dice quando scade", () => {
    expect(quandoScade("2027-01-03", "2027-01-01")).toBe("tra 2 giorni");
    expect(quandoScade("2026-12-30", "2027-01-01")).toBe("in ritardo di 2 giorni");
  });
});
