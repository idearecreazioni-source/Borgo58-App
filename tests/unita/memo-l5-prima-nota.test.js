import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO libero, passo L5, quarta vista: la prima nota (30/11/2026). La prova vera sta nel blocco di verifica della migrazione
// (gira su Prova: la vista conta e somma come la tabella); qui si controlla la forma.
const sql = readFileSync(new URL("../../supabase/migrations/20261130000013_memo_l5_vista_prima_nota.sql", import.meta.url), "utf8");
const senzaCommenti = sql.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const vista = senzaCommenti.slice(
  senzaCommenti.indexOf("create or replace view memo_lettura.memo_v_prima_nota"),
  senzaCommenti.indexOf("comment on view memo_lettura.memo_v_prima_nota"),
);

describe("memo_v_prima_nota", () => {
  it("non porta codice fiscale, regione, note, riferimenti, legami, ne' l'id del soggetto", () => {
    for (const vietata of ["forager_tax_code", "harvest_region", "m.note", "document_reference", "riferimento_pagamento", "supplier_invoice_id", "prestito_id", "conto_id", "reservation_id", "fattura_emessa_id", "as entity_id"]) {
      expect(vista).not.toContain(vietata);
    }
    expect(vista).toContain("with (security_invoker = false)");
    expect(vista).toContain("as riga_id");
  });

  it("l'importo con segno e' entrata meno uscita, come il totale della lettura fissa; il saldo non c'e'", () => {
    expect(vista).toContain("case when m.direction::text = 'entrata' then m.amount else -m.amount end");
    expect(vista).not.toMatch(/saldo_tesoreria\(|sum\(/i);
    expect(sql).toContain("NON e'' il saldo");
  });

  it("la data si dichiara sulla colonna e nessuna funzione e' riscritta", () => {
    expect(sql).toContain("comment on column memo_lettura.memo_v_prima_nota.data is 'memo:data';");
    expect(senzaCommenti).not.toMatch(/create (or replace )?function/i);
  });

  it("permessi solo a memo_lettore; la verifica prova i dati riservati e non lascia residui", () => {
    expect(sql).toContain("grant select on memo_lettura.%I to memo_lettore");
    expect(senzaCommenti).not.toMatch(/grant select on memo_lettura\.\S+ to (anon|authenticated)/);
    for (const n of ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)"]) expect(sql).toContain(`VERIFICA ${n}`);
    expect(sql).toContain("pretendi_nessun_residuo");
    expect(sql).toContain("values ('20261130000013'");
  });
});
