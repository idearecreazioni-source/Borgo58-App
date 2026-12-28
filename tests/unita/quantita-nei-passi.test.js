import { describe, expect, it } from "vitest";
import { passoSenzaSegni, pezziPasso, segnaQuantita } from "../../src/lib/calcoli/quantitaNeiPassi";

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

  it("la proposta segna pesi e volumi, non tempi, rapporti e pezzature", () => {
    expect(segnaQuantita("Unisci 2500 ml di brodo e 38 g di salsa, cuoci 45 minuti a 90°C.")).toBe(
      "Unisci [2500 ml] di brodo e [38 g] di salsa, cuoci 45 minuti a 90°C."
    );
    expect(segnaQuantita("90 g per kg; palline da 20 g; 70 g a porzione; l'1 l'altro")).toBe(
      "90 g per kg; palline da 20 g; 70 g a porzione; l'1 l'altro"
    );
  });

  it("segnare due volte non raddoppia le parentesi", () => {
    const una = segnaQuantita("Aggiungi 580 g di panna");
    expect(segnaQuantita(una)).toBe(una);
  });
});
