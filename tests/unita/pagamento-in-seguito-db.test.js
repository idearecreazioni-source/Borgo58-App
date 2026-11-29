import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// «Chiudi, pagamento in seguito», parte database (30/11/2026). Prove SUL TESTO delle due migrazioni: quelle vere
// (staff escluso, incasso, fattura prima o dopo, nessun secondo documento) stanno nel blocco di verifica della seconda
// migrazione, che gira su Prova e nei Controlli.
const M1 = readFileSync("supabase/migrations/20261130000001_lo_stato_da_incassare.sql", "utf8");
const M2 = readFileSync("supabase/migrations/20261130000002_chiudi_pagamento_in_seguito.sql", "utf8");
const senzaCommenti = (t) => t.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const SQL2 = senzaCommenti(M2);
const corpoDi = (nome) => {
  const da = SQL2.indexOf(`create or replace function ${nome}(`);
  expect(da, nome).toBeGreaterThan(-1);
  return SQL2.slice(da, SQL2.indexOf("$funzione$;", da) > 0 && SQL2.indexOf("$funzione$;", da) < SQL2.indexOf("create or replace function", da + 10) ? SQL2.indexOf("$funzione$;", da) : SQL2.indexOf(";\n", SQL2.indexOf("end;", da)) + 2);
};

describe("lo stato nuovo", () => {
  it("nasce da solo in una migrazione a sé (un valore nuovo di un enum non si usa nella stessa transazione)", () => {
    expect(senzaCommenti(M1)).toMatch(/alter type order_status add value if not exists 'da_incassare'/);
    expect(senzaCommenti(M1)).not.toMatch(/create or replace function|create policy|alter table/);
    expect(SQL2).not.toMatch(/alter type order_status/);
  });
});

describe("la chiusura «in seguito»", () => {
  const f = corpoDi("close_order_deferred");

  it("la fa chi ha un ruolo (anche lo staff), mai un utente senza ruolo", () => {
    expect(f).toMatch(/from user_roles where user_id = auth\.uid\(\)/);
    expect(f).not.toMatch(/is_titolare/);
  });

  it("non incassa niente: nessuna quota, nessuna caparra, nessun movimento; il magazzino scarica", () => {
    expect(f).not.toMatch(/insert into order_payments|sistema_caparra_del_conto|cash_movements/);
    expect(f).toContain("perform scarica_magazzino_conto(p_order_id)");
  });

  it("non si passa il prezzo del coperto e un conto con quote scritte si rifiuta", () => {
    expect(SQL2).toMatch(/function close_order_deferred\(\s*p_order_id uuid,\s*p_nome\s+text default null\s*\)/);
    expect(f).toMatch(/exists \(select 1 from order_payments where order_id = p_order_id\)/);
  });
});

describe("l'incasso e l'elenco: solo il titolare", () => {
  it("incassa solo il titolare, una volta sola, senza scaricare di nuovo il magazzino", () => {
    const f = corpoDi("incassa_conto_differito");
    expect(f).toMatch(/if not \(select is_titolare\(\)\) then/);
    expect(f).toMatch(/status::text <> 'da_incassare'/);
    expect(f).toContain("for update");
    expect(f).not.toMatch(/scarica_magazzino_conto/);
    expect(f).toMatch(/incassato_il = now\(\)/);
  });

  it("l'elenco lo vede solo il titolare e usa la serata di servizio (non il giorno di calendario)", () => {
    const f = corpoDi("conti_da_incassare");
    expect(f).toMatch(/if not \(select is_titolare\(\)\) then/);
    expect(f).toContain("serata_di_servizio() - serata_di_servizio(o.closed_at)");
  });

  it("nessuna delle quattro funzioni è aperta ad anon, e tutte e tre le operazioni hanno il loro grant", () => {
    for (const nome of ["close_order_deferred\\(uuid, text\\)", "incassa_conto_differito\\(uuid, text, jsonb, boolean\\)", "conti_da_incassare\\(\\)"]) {
      expect(SQL2).toMatch(new RegExp(`revoke all on function ${nome} from public, anon, authenticated;`));
      expect(SQL2).toMatch(new RegExp(`grant execute on function ${nome} to authenticated;`));
    }
    expect(SQL2).toMatch(/revoke all on function conto_e_da_incassare\(uuid\) from public, anon;/);
  });
});

describe("le regole nel database", () => {
  it("lo staff non legge, non cambia e non crea un conto da incassare (policy RESTRITTIVE)", () => {
    for (const quando of ["select", "update", "insert"]) {
      expect(SQL2).toMatch(new RegExp(`create policy orders_da_incassare_solo_titolare_${quando} on orders\\s+as restrictive for ${quando} to authenticated`));
    }
  });

  it("le righe e le quote di un conto da incassare non si scrivono (la domanda la fa una funzione fuori dalla RLS)", () => {
    for (const t of ["order_items", "order_payments"]) {
      for (const quando of ["insert", "update", "delete"]) {
        expect(SQL2).toMatch(new RegExp(`create policy ${t}_da_incassare_${quando} on ${t}\\s+as restrictive for ${quando}`));
      }
    }
    expect(SQL2).toMatch(/function conto_e_da_incassare\(p_order_id uuid\)\s+returns boolean\s+language sql\s+stable\s+security definer/);
  });

  it("la traccia (chi ha chiuso, quando incassato, nome) la cambia solo il titolare", () => {
    expect(SQL2).toMatch(/before update of nome_da_incassare, da_incassare_da, incassato_il on orders/);
    expect(SQL2).toContain("current_user in ('authenticated', 'anon')");
    expect(SQL2).toContain("errcode = '42501'");
  });

  it("un solo documento per conto, nessuno scontrino su un conto da incassare, anche all'inserimento", () => {
    expect(SQL2).toMatch(/before insert or update of documento_fiscale, status on orders/);
    expect(SQL2).toContain("Un conto da incassare non ha scontrino");
    expect(SQL2).toMatch(/old\.documento_fiscale in \('scontrino', 'fattura'\)/);
  });

  it("la fattura si puo' emettere anche prima dell'incasso, e la prenotazione risulta servita", () => {
    expect(SQL2).toMatch(/v_o\.status::text not in \('chiuso', 'da_incassare'\)/);
    expect(SQL2).toMatch(/new\.status::text in \('chiuso', 'da_incassare'\)/);
  });
});

describe("la verifica dentro la migrazione", () => {
  it("prova davvero i permessi dello staff, la traccia, l'incasso doppio, la fattura prima e il secondo documento", () => {
    for (const n of ["VERIFICA (1)", "VERIFICA (4 bis)", "VERIFICA (5)", "VERIFICA (5 bis)", "VERIFICA (5 ter)", "VERIFICA (6)", "VERIFICA (7)", "VERIFICA (8)", "VERIFICA (9)", "VERIFICA (10)", "VERIFICA (11)", "VERIFICA (12)"]) {
      expect(M2).toContain(n);
    }
    expect(M2).toContain("set local role authenticated");
    expect(M2).toContain("pretendi_nessun_residuo");
    expect(M2).toMatch(/insert into applied_migrations \(version, name\)\s+values \('20261130000002', 'chiudi_pagamento_in_seguito'\)/);
  });
});
