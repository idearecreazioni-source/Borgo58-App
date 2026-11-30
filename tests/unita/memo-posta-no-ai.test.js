import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// La posta di MEMO non mostra le proposte dei documenti riservati (30/11/2026). La prova vera sta nel blocco di verifica della
// migrazione (gira su Prova); qui si controlla che la forma non cambi per sbaglio.
const sql = readFileSync(new URL("../../supabase/migrations/20261130000008_memo_posta_non_mostra_i_documenti_riservati.sql", import.meta.url), "utf8");

describe("memo_v_posta e i documenti con «non far leggere all'AI»", () => {
  it("ogni campo proposta_* esce vuoto se il documento collegato e' riservato", () => {
    for (const campo of ["titolo", "tipo", "data", "controparte", "importo", "scadenza", "sintesi"]) {
      expect(sql).toContain("coalesce(d.no_ai, false) then null else m.proposta_" + campo + " end");
    }
    expect(sql).toContain("left join public.documents d on d.id = m.documento_id");
  });

  it("e' solo una vista: nessuna funzione, nessun permesso, e la vista non usa i permessi di chi chiede (come la L1)", () => {
    expect(sql).toContain("with (security_invoker = false)");
    expect(sql).not.toMatch(/create (or replace )?function|\bgrant\b|\brevoke\b|alter role/i);
  });

  it("il blocco di verifica prova riservato, aperto, senza documento, acceso dopo e spento", () => {
    for (const n of ["(2)", "(3)", "(4)", "(5)", "(6)", "(7)"]) expect(sql).toContain(`VERIFICA ${n}`);
    expect(sql).toContain("pretendi_nessun_residuo");
    expect(sql).toContain("values ('20261130000008'");
  });
});
