// Gli scontrini della stanza di casa: foto e righe solo nelle cose private.

import { beforeEach, describe, expect, it, vi } from "vitest";

const passi = vi.hoisted(() => []);
const finte = vi.hoisted(() => ({ leggi: vi.fn(), carica: vi.fn(), inserisci: vi.fn(), tolte: vi.fn() }));

vi.mock("../../src/lib/api/assistenteFoto", () => ({ leggiFoto: finte.leggi }));
vi.mock("../../src/lib/supabase", () => ({
  supabase: {
    // Nessun `from` sulle tabelle dell'azienda: esploderebbe.
    storage: {
      from: (deposito) => ({
        upload: async (path) => {
          passi.push(["carica", deposito, path]);
          return finte.carica();
        },
        remove: async (paths) => {
          passi.push(["togli", deposito, paths[0]]);
          return { error: null };
        },
      }),
    },
    schema: (schema) => ({
      from: (tabella) => ({
        insert: async (riga) => {
          passi.push(["inserisci", schema, tabella, riga]);
          return finte.inserisci();
        },
        update: (campi) => ({
          eq: () => ({
            is: async () => {
              passi.push(["aggiorna", campi]);
              return { error: null };
            },
          }),
        }),
        delete: () => ({
          eq: () => ({
            is: () => ({
              select: async () => {
                passi.push(["cancella", tabella]);
                return { data: finte.tolte(), error: null };
              },
            }),
          }),
        }),
      }),
    }),
  },
}));

import { eliminaScontrinoPrivato, fotografaScontrino } from "../../src/lib/api/scontriniPrivati";

const pronta = { base64: "AA==", tipo: "image/jpeg" };

describe("Gli scontrini privati", () => {
  beforeEach(() => {
    passi.length = 0;
    finte.carica.mockReturnValue({ error: null });
    finte.inserisci.mockReturnValue({ error: null });
    finte.tolte.mockReturnValue([{ id: "k1" }]);
    finte.leggi.mockResolvedValue({ acquisto: { importo: 7.4, data: "2026-12-30", esercente: "Negozio finto" } });
  });

  it("prima la foto e la riga, poi la lettura riservata", async () => {
    expect(await fotografaScontrino(pronta, "k1")).toEqual({ avviso: null });
    expect(passi.map((p) => p[0])).toEqual(["carica", "inserisci", "aggiorna"]);
    expect(passi[0]).toEqual(["carica", "casa-scontrini", "k1.jpg"]);
    expect(passi[1].slice(1, 3)).toEqual(["casa_privata", "scontrini"]);
    expect(finte.leggi.mock.calls[0][0]).toMatchObject({ genere: "casa" });
    expect(passi[2][1]).toMatchObject({ importo: 7.4, data: "2026-12-30", negozio: "Negozio finto" });
  });

  it("se la lettura fallisce lo scontrino resta e lo si dice", async () => {
    finte.leggi.mockRejectedValue(new Error("tetto"));
    const { avviso } = await fotografaScontrino(pronta, "k1");
    expect(avviso).toContain("salvata");
    expect(passi.map((p) => p[0])).toEqual(["carica", "inserisci"]);
  });

  it("riprovando, foto e riga già scritte non fermano", async () => {
    finte.carica.mockReturnValue({ error: { statusCode: "409" } });
    finte.inserisci.mockReturnValue({ error: { code: "23505" } });
    await fotografaScontrino(pronta, "k1");
    expect(passi.at(-1)[0]).toBe("aggiorna");
  });

  it("se intanto era stato registrato, togliendolo lo si dice", async () => {
    finte.tolte.mockReturnValue([]);
    await expect(eliminaScontrinoPrivato({ id: "k1" })).rejects.toThrow("già registrato");
  });

  it("togliendolo se ne vanno prima la foto e poi la riga", async () => {
    await eliminaScontrinoPrivato({ id: "k1", foto_path: "k1.jpg" });
    expect(passi.map((p) => p[0])).toEqual(["togli", "cancella"]);
  });
});
