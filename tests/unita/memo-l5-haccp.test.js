import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO libero, passo L5, terza vista: l'HACCP (30/11/2026). La prova vera sta nel blocco di verifica della migrazione
// (gira su Prova: la vista conta come la lettura fissa); qui si controlla la forma.
const sql = readFileSync(new URL("../../supabase/migrations/20261130000012_memo_l5_vista_haccp.sql", import.meta.url), "utf8");
const senzaCommenti = sql.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const vista = senzaCommenti.slice(
  senzaCommenti.indexOf("create or replace view memo_lettura.memo_v_haccp"),
  senzaCommenti.indexOf("comment on view memo_lettura.memo_v_haccp"),
);

describe("memo_v_haccp", () => {
  it("mette insieme i cinque registri, come la lettura fissa", () => {
    for (const registro of ["'temperature'", "'non conformita'", "'ricevimento merci'", "'pulizie'", "'disinfestazione'"]) {
      expect(vista).toContain(registro);
    }
    expect(vista).toContain("public.haccp_temperature_logs t join public.haccp_equipment e");
    expect(vista).not.toContain("v_haccp_temperature_logs");
    expect((vista.match(/union all/g) ?? []).length).toBe(4);
  });

  it("non porta chi ha eseguito la disinfestazione, ne' il fornitore, ne' gli id veri", () => {
    for (const vietata of ["performed_by", "supplier_id", "equipment_id as"]) expect(vista).not.toContain(vietata);
    expect(vista).toContain("with (security_invoker = false)");
    expect(vista).toContain("as riga_id");
  });

  it("la data (un istante) si dichiara sulla colonna e nessuna funzione e' riscritta", () => {
    expect(sql).toContain("comment on column memo_lettura.memo_v_haccp.quando is 'memo:data';");
    expect(senzaCommenti).not.toMatch(/create (or replace )?function/i);
  });

  it("permessi solo a memo_lettore; la verifica confronta con la lettura fissa e non lascia residui", () => {
    expect(sql).toContain("grant select on memo_lettura.%I to memo_lettore");
    expect(senzaCommenti).not.toMatch(/grant select on memo_lettura\.\S+ to (anon|authenticated)/);
    expect(sql).toContain("memo_leggi_haccp(null)");
    for (const n of ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)"]) expect(sql).toContain(`VERIFICA ${n}`);
    expect(sql).toContain("pretendi_nessun_residuo");
    expect(sql).toContain("values ('20261130000012'");
  });
});
