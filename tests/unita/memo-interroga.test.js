import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO libero, passo L2 (30/11/2026): la porta `memo_interroga`. Prove SUL TESTO della migrazione; quelle vere (le tre domande
// contro le pagine e le richieste malevole, che girano come memo_lettore) stanno nel blocco di verifica, su Prova e nei Controlli.
const SQL = readFileSync("supabase/migrations/20261130000006_memo_interroga.sql", "utf8");
const CODICE = SQL.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const PORTA = CODICE.slice(CODICE.indexOf("create or replace function public.memo_interroga"), CODICE.indexOf("comment on function public.memo_interroga"));

describe("memo_interroga: le regole della porta", () => {
  it("e' di sola lettura (stable) e controlla il titolare per prima cosa", () => {
    expect(PORTA).toMatch(/\bstable\b/);
    expect(PORTA.indexOf("public.is_titolare()")).toBeGreaterThan(0);
    expect(PORTA.indexOf("public.is_titolare()")).toBeLessThan(PORTA.indexOf("jsonb_typeof(p_scheda)"));
  });

  it("passa al ruolo di sola lettura e non torna indietro: mai reset role", () => {
    expect(PORTA).toContain("set_config('role', 'memo_lettore', true)");
    expect(CODICE.split("do $verifica$")[0]).not.toMatch(/reset\s+role/i);
  });

  it("i nomi passano da %I e i valori da %L: nessun pezzo della scheda e' incollato nella domanda", () => {
    expect(PORTA).not.toMatch(/\|\|\s*\(?p_scheda/);
    expect(PORTA).not.toMatch(/\|\|\s*v_el\b/);
    expect(PORTA).toMatch(/quote_ident\('memo_v_' \|\| v_vista\)/);
    expect(PORTA).toContain("memo_lettura.");
  });

  it("l'intervallo di date e' obbligatorio, il limite e' 200, le chiavi sconosciute si rifiutano", () => {
    expect(PORTA).toContain("serve l''intervallo di date");
    expect(PORTA).toContain("c_limite_massimo constant integer := 200");
    expect(PORTA).toContain("la scheda non ammette");
  });

  it("riga_id (l'id vero) non e' nel catalogo e ogni calcolo ha un alias scritto dalla funzione", () => {
    expect(CODICE).toContain("a.attname <> 'riga_id'");
    expect(PORTA).not.toMatch(/'come'/);
  });

  it("e' aperta solo agli utenti collegati, a memo_lettore mai", () => {
    expect(CODICE).toContain("revoke all on function public.memo_interroga(jsonb) from public, anon, authenticated");
    expect(CODICE).toContain("grant execute on function public.memo_interroga(jsonb) to authenticated");
    expect(CODICE.split("do $verifica$")[0]).not.toMatch(/grant [^;]*memo_lettore/i);
  });

  it("la verifica prova le tre domande e le richieste malevole", () => {
    expect(SQL).toContain("DOMANDA 2");
    expect(SQL).toContain("DOMANDA 1");
    expect(SQL).toContain("DOMANDA 3");
    expect(SQL).toContain("DIECI RICHIESTE MALEVOLE");
    expect(SQL).toContain("pretendi_nessun_residuo");
  });
});
