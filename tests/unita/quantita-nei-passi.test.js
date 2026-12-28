import { describe, expect, it } from "vitest";
import { passoSenzaSegni, pezziPasso, cambiaSegno, quantitaDelPasso, segniNonCapiti } from "../../src/lib/calcoli/quantitaNeiPassi";

const detto = (t, f) =>
  pezziPasso(t, f)
    .map((p) => p.testo)
    .join("");

describe("i numeri dentro i passaggi", () => {
  it("cambia solo quello che è segnato", () => {
    expect(detto("Versa [750 g] di succo a 90 g per kg.", 3)).toBe("Versa 2250 g di succo a 90 g per kg.");
  });

  it("a ×1 toglie le parentesi e basta, numeri com'erano", () => {
    expect(passoSenzaSegni("Unisci [1.250 g] e [0,50 l]")).toBe("Unisci 1.250 g e 0,50 l");
  });

  it("intervalli, migliaia, virgole e numeri senza unità", () => {
    expect(detto("[40-50 g], [1.250 g], [0,5 l], [3] uova", 2)).toBe("80–100 g, 2500 g, 1 l, 6 uova");
  });

  it("tempi, temperature e teglie non si moltiplicano nemmeno se segnati", () => {
    expect(detto("[45 min] a [63 °C] in teglia da [20 cm]", 3)).toBe("45 min a 63 °C in teglia da 20 cm");
  });

  it("una parentesi che non è una quantità resta com'è", () => {
    expect(detto("Sale [facoltativo]", 2)).toBe("Sale [facoltativo]");
  });

});

// I casi trovati dall'esame del 28/12: un numero sbagliato qui finisce in pentola.
describe("nel dubbio non si cambia", () => {
  it("il punto decimale non diventa migliaia", () => {
    expect(detto("[0.500 kg] e [1.5 l] e [1.250 g]", 3)).toBe("1,5 kg e 4,5 l e 3750 g");
  });

  it("frazioni, composti, tempi e percentuali restano fermi e senza parentesi", () => {
    const t = "[1/2 l] [1 kg e mezzo] [20'] [3 settimane] [2%] [12 g/kg] [circa 500 g]";
    expect(detto(t, 3)).toBe("1/2 l 1 kg e mezzo 20' 3 settimane 2% 12 g/kg circa 500 g");
    expect(segniNonCapiti(t)).toHaveLength(7);
    expect(segniNonCapiti("[750 g] [facoltativo]")).toEqual([]);
  });

  it("con chili e litri il punto seguito da tre cifre non si indovina", () => {
    expect(detto("[1.250 kg] e [00 g]", 3)).toBe("1.250 kg e 00 g");
  });
});

describe("le quantità da scegliere", () => {
  it("si trovano pesi e volumi, niente è segnato da solo", () => {
    const q = quantitaDelPasso("Versa 750 g di succo, 45 minuti a 90 °C, poi 1/2 l e 1 500 g.");
    expect(q.map((x) => [x.detto, x.segnata])).toEqual([["750 g", false]]);
  });

  it("un tocco segna solo quella, un altro la toglie", () => {
    const t = "Versa 750 g di succo e 30 g di sale.";
    const segnato = cambiaSegno(t, quantitaDelPasso(t)[1]);
    expect(segnato).toBe("Versa 750 g di succo e [30 g] di sale.");
    expect(cambiaSegno(segnato, quantitaDelPasso(segnato)[1])).toBe(t);
  });
});
