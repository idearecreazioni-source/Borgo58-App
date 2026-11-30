import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO libero, passo L5, seconda vista: i conteggi di cassa (30/11/2026). La prova vera sta nel blocco di verifica della
// migrazione (gira su Prova); qui si controlla la forma.
const sql = readFileSync(new URL("../../supabase/migrations/20261130000011_memo_l5_vista_conteggi_cassa.sql", import.meta.url), "utf8");
const senzaCommenti = sql.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const vista = senzaCommenti.slice(
  senzaCommenti.indexOf("create or replace view memo_lettura.memo_v_conteggi_cassa"),
  senzaCommenti.indexOf("comment on view memo_lettura.memo_v_conteggi_cassa"),
);

describe("memo_v_conteggi_cassa", () => {
  it("non porta la nota, chi ha contato, il movimento, ne' l'id della societa'", () => {
    for (const vietata of ["k.nota", "contato_da", "movimento_id", "as entity_id"]) expect(vista).not.toContain(vietata);
    expect(vista).toContain("with (security_invoker = false)");
    expect(vista).toContain("k.id                       as riga_id");
  });

  it("il teorico e' quello fotografato (nessun ricalcolo) e la data si dichiara sulla colonna", () => {
    expect(vista).toContain("k.teorico                  as teorico");
    expect(vista).not.toMatch(/sum\(|cash_movements|saldo/i);
    expect(sql).toContain("comment on column memo_lettura.memo_v_conteggi_cassa.contato_il is 'memo:data';");
  });

  it("nessuna funzione riscritta e permessi solo a memo_lettore", () => {
    expect(senzaCommenti).not.toMatch(/create (or replace )?function/i);
    expect(sql).toContain("grant select on memo_lettura.%I to memo_lettore");
    expect(senzaCommenti).not.toMatch(/grant select on memo_lettura\.\S+ to (anon|authenticated)/);
  });

  it("il blocco di verifica prova la nota riservata, la tabella chiusa e non lascia residui", () => {
    for (const n of ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)"]) expect(sql).toContain(`VERIFICA ${n}`);
    expect(sql).toContain("pretendi_nessun_residuo");
    expect(sql).toContain("values ('20261130000011'");
  });
});
