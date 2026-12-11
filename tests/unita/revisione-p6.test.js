import { describe, expect, it } from "vitest";
import { segnalazioniValide } from "../../supabase/functions/controlla-testo/regole.ts";

// Revisione del 9/12, basso 19: si accettano solo correzioni piccole.
const risposta = (sbagliato, proposta) => JSON.stringify([{ testo: 1, sbagliato, proposta, motivo: "x" }]);

describe("controlla il testo: solo correzioni piccole", () => {
  it("tiene un accento o una doppia", () => {
    expect(segnalazioniValide(risposta("un pò di vino", "un po' di vino"), ["un pò di vino"])).toHaveLength(1);
  });
  it("scarta chi riscrive la frase con un importo in lettere", () => {
    expect(segnalazioniValide(risposta("menu degustazione", "menu degustazione a venti euro"), ["menu degustazione"])).toHaveLength(0);
  });
});
