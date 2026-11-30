import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO libero, passo L5, prima vista: i preventivi (30/11/2026). La prova vera sta nel blocco di verifica della migrazione
// (gira su Prova); qui si controlla la forma: niente dati riservati, permessi, colonna di data dichiarata sulla colonna.
const sql = readFileSync(new URL("../../supabase/migrations/20261130000010_memo_l5_vista_preventivi.sql", import.meta.url), "utf8");
const senzaCommenti = sql.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const vista = senzaCommenti.slice(
  senzaCommenti.indexOf("create or replace view memo_lettura.memo_v_preventivi"),
  senzaCommenti.indexOf("comment on view memo_lettura.memo_v_preventivi"),
);

describe("memo_v_preventivi", () => {
  it("non porta telefono, email, note, costi, ne' id veri di altre tabelle", () => {
    for (const vietata of ["cliente_telefono", "cliente_email", "p.note", "costo_cibo", "costo_rilevato_il", "food_cost", "customer_id", "entity_id", "accettato_da", "reservation_id as"]) {
      expect(vista).not.toContain(vietata);
    }
    expect(vista).toContain("p.id                                                  as riga_id");
    expect(vista).toContain("with (security_invoker = false)");
  });

  it("stessa regola della pagina: tutti i preventivi, anche le versioni successive, senza filtri", () => {
    expect(vista).toContain("from public.preventivi p;");
  });

  it("la colonna di data la dichiara la colonna (memo:data) e il catalogo la legge da li', con le otto viste di prima come riserva", () => {
    expect(sql).toContain("comment on column memo_lettura.memo_v_preventivi.data_evento is 'memo:data';");
    expect(sql).toContain("col_description(r.oid, a.attnum) = 'memo:data'");
    for (const v of ["conti_sala", "incassi_giornalieri", "prenotazioni", "fatture_fornitori", "ho_pagato_io", "prestiti", "assenze_personale", "posta"]) {
      expect(sql).toContain(`when '${v}' then`);
    }
    expect(sql).toContain("-- rete-guardie: memo_catalogo");
  });

  it("i permessi sono quelli della L1: solo memo_lettore", () => {
    expect(sql).toContain("revoke all on memo_lettura.%I from public, anon, authenticated, service_role");
    expect(sql).toContain("grant select on memo_lettura.%I to memo_lettore");
    expect(senzaCommenti).not.toMatch(/grant select on memo_lettura\.\S+ to (anon|authenticated)/);
  });

  it("il blocco di verifica prova i dati riservati e la tabella chiusa, e non lascia residui", () => {
    for (const n of ["(1)", "(2)", "(4)", "(5)", "(6)", "(7)", "(8)"]) expect(sql).toContain(`VERIFICA ${n}`);
    expect(sql).toContain("pretendi_nessun_residuo");
    expect(sql).toContain("values ('20261130000010'");
  });
});
