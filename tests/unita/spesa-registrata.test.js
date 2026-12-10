import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Revisione del 9/12, punto 8. Le funzioni di Casa importano solo dalla propria
// cartella, quindi il ritentativo è copiato quattro volte: le copie restano uguali.
const FUNZIONI = ["leggi-foto", "ricetta-da-link", "controlla-testo", "schede-prodotto"];
const leggi = (percorso) => readFileSync("supabase/functions/" + percorso, "utf8").replace(/\r\n/g, "\n");

describe("la spesa del modello si registra con tre tentativi", () => {
  it("le quattro copie sono identiche", () => {
    const copie = FUNZIONI.map((n) => leggi(n + "/registra.ts"));
    expect(new Set(copie).size).toBe(1);
    expect(copie[0]).toContain("tentativo <= 3");
  });

  it("nessuna scrive la spesa per un'altra strada", () => {
    for (const n of FUNZIONI) {
      expect(leggi(n + "/index.ts"), n).not.toMatch(/supabase\.rpc\("registra_(lettura|controllo)/);
    }
  });
});
