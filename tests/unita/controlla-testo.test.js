import { describe, expect, it } from "vitest";
import { segnalazioniValide, testiValidi } from "../../supabase/functions/controlla-testo/regole";

const TESTI = ["La torta e pronta alle 20", "Fiori sul tavolo"];
const risposta = (...voci) => `Ecco:\n${JSON.stringify(voci)}`;

describe("controlla il testo — le regole", () => {
  it("tiene solo ciò che si ritrova nel testo, cambia qualcosa e lascia i numeri", () => {
    const buone = segnalazioniValide(
      risposta(
        { testo: 1, sbagliato: "torta e pronta", proposta: "torta è pronta", motivo: "accento" },
        { testo: 1, sbagliato: "alle 20", proposta: "alle 21", motivo: "numero cambiato" },
        { testo: 2, sbagliato: "non c'è", proposta: "altro", motivo: "inventata" },
        { testo: 2, sbagliato: "Fiori", proposta: "Fiori", motivo: "uguale" },
        { testo: 9, sbagliato: "Fiori", proposta: "Fiore", motivo: "testo inesistente" },
      ),
      TESTI,
    );
    expect(buone).toEqual([{ dove: TESTI[0], sbagliato: "torta e pronta", proposta: "torta è pronta", motivo: "accento" }]);
  });

  it("due segnalazioni sulla stessa parola non si sovrappongono: resta la prima", () => {
    const testo = ["ciò che e stato deto"];
    const buone = segnalazioniValide(
      risposta(
        { testo: 1, sbagliato: "che e stato", proposta: "che è stato", motivo: "accento" },
        { testo: 1, sbagliato: "stato deto", proposta: "stato detto", motivo: "doppia" },
        { testo: 1, sbagliato: "deto", proposta: "detto", motivo: "doppia" },
      ),
      testo,
    );
    expect(buone.map((b) => b.sbagliato).sort()).toEqual(["che e stato", "deto"]);
  });

  it("lo stesso errore in due punti e due testi uguali valgono ciascuno la loro volta", () => {
    const due = segnalazioniValide(
      risposta(
        { testo: 1, sbagliato: "deto", proposta: "detto", motivo: "doppia" },
        { testo: 1, sbagliato: "deto", proposta: "detto", motivo: "doppia" },
      ),
      ["deto e deto"],
    );
    expect(due).toHaveLength(2);
    const uguali = segnalazioniValide(
      risposta(
        { testo: 1, sbagliato: "deto", proposta: "detto", motivo: "doppia" },
        { testo: 2, sbagliato: "deto", proposta: "detto", motivo: "doppia" },
      ),
      ["deto", "deto"],
    );
    expect(uguali).toHaveLength(2);
  });

  it("una risposta illeggibile non passa per «nessun errore»", () => {
    expect(segnalazioniValide("non saprei", TESTI)).toBeNull();
    expect(segnalazioniValide("[rotto", TESTI)).toBeNull();
    expect(segnalazioniValide("[]", TESTI)).toEqual([]);
  });

  it("rifiuta richieste vuote, sbagliate o troppo lunghe", () => {
    expect(testiValidi(["  "]).ok).toBe(false);
    expect(testiValidi("ciao").ok).toBe(false);
    expect(testiValidi([1]).ok).toBe(false);
    expect(testiValidi(["a".repeat(4001)]).ok).toBe(false);
    expect(testiValidi([" ciao "])).toEqual({ ok: true, testi: ["ciao"] });
  });
});
