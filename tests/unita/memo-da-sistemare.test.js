import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strumentoPropostaDaSistemare, validaDaSistemare } from "../../supabase/functions/memo-chat/promemoria";

const leggi = (f) => readFileSync(f, "utf8");
const senzaCommenti = (s) => s.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const viste = senzaCommenti(leggi("supabase/migrations/20261226000002_memo_vede_da_sistemare.sql"));

describe("MEMO e «Da sistemare»", () => {
  it("propone solo un testo non vuoto e non troppo lungo, ripulito", () => {
    expect(validaDaSistemare({ testo: "  cemento​  dal  fornitore " })).toEqual({
      ok: true,
      proposta: { tipo: "da_sistemare", testo: "cemento dal fornitore" },
    });
    for (const input of [null, {}, { testo: " " }, { testo: 5 }, { testo: "x".repeat(501) }]) {
      expect(validaDaSistemare(input).ok).toBe(false);
    }
  });

  it("la funzione online non scrive: solo la scheda", () => {
    const codice = leggi("supabase/functions/memo-chat/index.ts");
    expect(strumentoPropostaDaSistemare.description).toContain("NON scrive niente");
    expect(codice).toContain("strumentoPropostaDaSistemare]");
    expect(codice).not.toContain('rpc("annota_da_sistemare"');
  });

  it("le viste sono solo del lettore di MEMO e non portano chiave, percorso della foto o autore", () => {
    const daSistemare = viste.slice(0, viste.indexOf("comment on view"));
    for (const vietata of ["s.chiave", "s.creata_da", "as foto_path"]) expect(daSistemare).not.toContain(vietata);
    expect(viste).not.toMatch(/grant \S+ on memo_lettura\.\S+ to (anon|authenticated|service_role)/);
    expect(viste).not.toMatch(/create (or replace )?function/i);
  });

  it("il previsto si cambia solo su richiesta: la migrazione tocca le sole istruzioni di quel tipo", () => {
    const sql = senzaCommenti(leggi("supabase/migrations/20261226000001_memo_previsto_solo_se_chiesto.sql"));
    expect(sql).toContain("where tipo = 'piano_voce_aggiorna'");
    expect(sql).not.toMatch(/update piano_voci|create (or replace )?function/i);
  });
});
