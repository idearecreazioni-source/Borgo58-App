// I conti privati di casa stanno solo nello schema `casa_privata`.

import { beforeEach, describe, expect, it, vi } from "vitest";

const scritture = vi.hoisted(() => []);

vi.mock("../../src/lib/supabase", () => ({
  supabase: {
    // Nessun `from` qui: una lettura o scrittura sulle tabelle dell'azienda esploderebbe.
    schema: (schema) => ({
      from: (tabella) => ({
        insert: async (righe) => {
          scritture.push({ schema, tabella, righe });
          return { data: null, error: null };
        },
      }),
    }),
  },
}));

import { registraPrivatoConCarta, spostaPrivato } from "../../src/lib/api/contiPrivati";

describe("I conti privati", () => {
  beforeEach(() => {
    scritture.length = 0;
  });

  it("la spesa con la carta sono due righe in un inserimento solo, nella stanza", async () => {
    const id = await registraPrivatoConCarta({ importo: 10, data: "2026-12-31", categoria: "Spesa", rata: "r1" });
    expect(scritture).toHaveLength(1);
    expect(scritture[0]).toMatchObject({ schema: "casa_privata", tabella: "movimenti" });
    const [esce, entra] = scritture[0].righe;
    expect(esce).toMatchObject({ id, direzione: "uscita", mezzo: "cassa", riferimento: `cc:${id}|rata:r1` });
    expect(entra).toMatchObject({ direzione: "entrata", categoria: "Dal conto corrente", riferimento: `cc:${id}` });
  });

  it("il prelievo esce dal libretto ed entra nei contanti", async () => {
    await spostaPrivato({ versoIlLibretto: false, importo: 50, data: "2026-12-31" });
    expect(scritture[0].righe.map((r) => [r.direzione, r.mezzo])).toEqual([
      ["uscita", "banca"],
      ["entrata", "cassa"],
    ]);
  });
});
