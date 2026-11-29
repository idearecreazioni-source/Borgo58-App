import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Il promemoria della caparra (29/11/2026), parte database: una lettura, solo titolare, senza costi.
// Sono prove SUL TESTO della migrazione; quelle vere (importi, residuo, motivi, staff) stanno nel blocco di
// verifica della migrazione, che gira su Prova e nei Controlli.
const SQL = readFileSync("supabase/migrations/20261129000001_il_promemoria_della_caparra.sql", "utf8");
const SENZA_COMMENTI = SQL.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const inizio = SENZA_COMMENTI.indexOf("create or replace function promemoria_caparra");
const fine = SENZA_COMMENTI.indexOf("$$;", inizio);
const FUNZIONE = SENZA_COMMENTI.slice(inizio, fine);

describe("promemoria_caparra: solo lettura", () => {
  it("è stable, security definer, con il percorso fisso", () => {
    expect(FUNZIONE).toMatch(/language plpgsql\s+stable\s+security definer\s+set search_path = public/);
  });

  it("non scrive niente: nessun insert, update, delete, né chiamata a funzioni che scrivono", () => {
    expect(FUNZIONE).not.toMatch(/\b(insert\s+into|update\s+\w+\s+set|delete\s+from)\b/i);
    expect(FUNZIONE).not.toMatch(/registra_caparra|registra_foglio_preventivo|trattieni_caparra|accetta_preventivo|salva_preventivo/);
  });

  it("è del solo titolare, e nessun altro ruolo la esegue", () => {
    expect(FUNZIONE).toMatch(/if not \(select is_titolare\(\)\) then\s+raise exception/);
    expect(SENZA_COMMENTI).toMatch(/revoke all on function promemoria_caparra\(uuid\) from public, anon, authenticated;/);
    expect(SENZA_COMMENTI).toMatch(/grant execute on function promemoria_caparra\(uuid\) to authenticated;/);
  });
});

describe("promemoria_caparra: niente costi, vuoto non è zero", () => {
  it("non nomina nessuna colonna di costo nel risultato", () => {
    const risultato = FUNZIONE.slice(FUNZIONE.lastIndexOf("return jsonb_build_object("));
    expect(risultato).not.toMatch(/costo|food|margine|avvertenza|extra_totale/i);
  });

  it("dice perché non c'è un foglio, in sette modi, senza inventare uno zero", () => {
    for (const motivo of ["non_accettato", "nessuna_caparra", "caparra_usata", "caparra_tenuta", "senza_prezzo", "caparra_oltre_il_totale", "evento_annullato"]) {
      expect(FUNZIONE).toContain(`'${motivo}'`);
    }
    expect(FUNZIONE).toMatch(/'pronto', false/);
  });

  it("il residuo si calcola in un posto solo, arrotondato", () => {
    expect(FUNZIONE).toContain("round(v_totale - v_importo, 2)");
    expect(FUNZIONE.match(/round\(v_totale - v_importo, 2\)/g)).toHaveLength(1);
  });

  it("non ripiega mai sulla versione aperta a schermo: senza versione accettata dice evento_annullato", () => {
    expect(FUNZIONE).not.toMatch(/v_v := v_p/);
  });

  it("non pretende la scadenza del preventivo, e usa l'ultima versione accettata", () => {
    expect(FUNZIONE).not.toMatch(/valido_fino_al/);
    expect(FUNZIONE).toMatch(/stato = 'accettato'\s+order by accettato_il desc/);
  });
});

describe("promemoria_caparra: la verifica dentro la migrazione", () => {
  it("c'è, prova i casi, si registra", () => {
    for (const n of ["VERIFICA (1)", "VERIFICA (2)", "VERIFICA (3)", "VERIFICA (4)", "VERIFICA (5)", "VERIFICA (6)", "VERIFICA (7)", "VERIFICA (8)", "VERIFICA (9)", "VERIFICA (10)", "VERIFICA (11)"]) {
      expect(SQL).toContain(n);
    }
    expect(SQL).toContain("pretendi_nessun_residuo");
    expect(SQL).toMatch(/insert into applied_migrations \(version, name\)\s+values \('20261129000001', 'il_promemoria_della_caparra'\)/);
  });
});
