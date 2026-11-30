import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO e il pagamento «in seguito» (30/11/2026): la vista dei conti di sala attribuisce i soldi al giorno dell'INCASSO,
// come le pagine di cassa. Prove SUL TESTO della migrazione; quelle vere (MEMO contro la quadratura della pagina, con un
// conto consumato un giorno e incassato giorni dopo) stanno nel blocco di verifica, che gira su Prova e nei Controlli.
const SQL = readFileSync("supabase/migrations/20261130000005_memo_vede_il_giorno_dell_incasso.sql", "utf8");
const SENZA_COMMENTI = SQL.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const da = SENZA_COMMENTI.indexOf("create or replace view memo_lettura.memo_v_conti_sala");
const VISTA = SENZA_COMMENTI.slice(da, SENZA_COMMENTI.indexOf("comment on view", da));

describe("MEMO: la vista dei conti segue l'incasso", () => {
  it("la serata e' quella dell'incasso, con ripiego sulla chiusura", () => {
    expect(VISTA).toContain("memo_lettura.f_serata(coalesce(o.incassato_il, o.closed_at)) as serata");
  });

  it("il consumo resta leggibile: chiuso_il invariato, serata_consumo e incassato_il in fondo", () => {
    expect(VISTA).toContain("o.closed_at                            as chiuso_il");
    const dopoNote = VISTA.slice(VISTA.indexOf("as note"), VISTA.indexOf("  from public.orders o"));
    expect(dopoNote).toMatch(/as note,\s+o\.incassato_il\s+as incassato_il,\s+memo_lettura\.f_serata\(o\.closed_at\)\s+as serata_consumo\s*$/);
  });

  it("e' ancora una vista del ruolo di sola lettura: stesso schema, nessun permesso nuovo", () => {
    expect(SENZA_COMMENTI).toContain("with (security_invoker = false)");
    expect(SENZA_COMMENTI).not.toMatch(/\bgrant\b/i);
  });

  it("la verifica confronta MEMO con la quadratura della pagina sul giorno dell'incasso", () => {
    expect(SQL).toContain("quadratura_fiscale_per_giorno");
    expect(SQL).toContain("pretendi_nessun_residuo");
    expect(SQL).toContain("delete from deleted_records where record_id = any(v_ids)");
  });
});
