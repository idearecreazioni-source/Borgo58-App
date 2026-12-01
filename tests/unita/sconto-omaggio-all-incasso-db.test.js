import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Sconto e omaggio all'incasso di un conto «da incassare», parte database (1/12/2026). Prove SUL TESTO della migrazione: quelle
// vere (magazzino non scaricato due volte, caparra, staff escluso, conto con fattura) stanno nel blocco di verifica, che gira su
// Prova e nei Controlli.
const SQL_COMPLETO = readFileSync("supabase/migrations/20261201000001_sconto_omaggio_all_incasso.sql", "utf8");
const senzaCommenti = (t) => t.split("\n").filter((r) => !r.trim().startsWith("--")).join("\n");
const SQL = senzaCommenti(SQL_COMPLETO);
const inizio = SQL.indexOf("create or replace function incassa_conto_differito_con_sconto_omaggio(");
const fine = SQL.indexOf("$funzione$;", inizio);
const FUNZIONE = SQL.slice(inizio, fine);
const FIRMA = "incassa_conto_differito_con_sconto_omaggio\\(uuid, boolean, numeric, numeric, uuid, text, uuid, uuid, text, text, jsonb, boolean\\)";

describe("la funzione sorella dell'incasso con sconto o omaggio", () => {
  it("esiste ed e' dichiarata una volta sola", () => {
    expect(inizio).toBeGreaterThan(-1);
    expect(fine).toBeGreaterThan(inizio);
    expect(SQL.match(/create or replace function incassa_conto_differito_con_sconto_omaggio\(/g)).toHaveLength(1);
  });

  it("la fa solo il titolare, su un conto da incassare, una volta sola, con il conto bloccato", () => {
    expect(FUNZIONE).toMatch(/if not \(select is_titolare\(\)\) then/);
    expect(FUNZIONE).toMatch(/status::text <> 'da_incassare'/);
    expect(FUNZIONE).toContain("for update");
  });

  it("NON scarica di nuovo il magazzino e NON riscrive l'ora di chiusura", () => {
    expect(FUNZIONE).not.toMatch(/scarica_magazzino_conto/);
    expect(FUNZIONE).not.toMatch(/closed_at\s*=/);
    expect(FUNZIONE).toMatch(/incassato_il\s+= now\(\)/);
  });

  it("riusa la regola della Sala: stesso registro, causale obbligatoria e di tipo sconto/omaggio, totale a schermo confrontato", () => {
    expect(FUNZIONE).toMatch(/insert into discounts_gifts/);
    expect(FUNZIONE).toMatch(/if p_causale_id is null then/);
    expect(FUNZIONE).toMatch(/kind = 'sconto_omaggio' and active/);
    expect(FUNZIONE).toMatch(/abs\(p_expected_full_amount - v_conto\.totale\) > 0\.01/);
    expect(FUNZIONE).toMatch(/costo_ingredienti_conto\(p_order_id\)/);
  });

  it("il giorno dello sconto o dell'omaggio e' la serata dell'incasso", () => {
    expect(FUNZIONE).toMatch(/serata_di_servizio\(\),/);
  });

  it("un conto con un documento fiscale, o anche solo con una fattura in bozza, non si sconta ne' si omaggia", () => {
    expect(FUNZIONE).toMatch(/v_order\.documento_fiscale is not null\s+or exists \(select 1 from fatture_emesse where order_id = p_order_id\)/);
  });

  it("una divisione a mano ammette solo contante e carta: la caparra la scrive solo il database", () => {
    expect(FUNZIONE).toMatch(/not in \('contante', 'carta'\)\) then\s+raise exception 'Metodo di pagamento non valido nella divisione/);
  });

  it("uno sconto incassa meno del totale (zero euro di sconto non e' uno sconto) e le note hanno un tetto", () => {
    expect(FUNZIONE).toMatch(/if v_incassato >= v_conto\.totale then/);
    expect(FUNZIONE).toContain("left(btrim(p_causale_note), 500)");
    expect(FUNZIONE).toContain("left(btrim(p_note), 500)");
  });

  it("la caparra passa dalla stessa funzione dell'incasso normale: omaggio = zero scalato, sconto = quanto incassato", () => {
    expect(FUNZIONE).toMatch(/if p_scala_caparra then\s+v_esito := sistema_caparra_del_conto\(p_order_id, v_incassato\);/);
  });

  it("l'omaggio non scrive quote; lo sconto le scrive, con contanti o carta, e la somma deve tornare", () => {
    expect(FUNZIONE).toMatch(/if not p_is_gift then/);
    expect(FUNZIONE).toMatch(/p_payment_method not in \('contante', 'carta'\)/);
    expect(FUNZIONE).toMatch(/abs\(v_somma - v_incassato\) > 0\.01/);
    expect(FUNZIONE).toMatch(/Uno sconto incassa qualcosa/);
  });

  it("nessun accesso ad anon, e il grant e' solo agli utenti autenticati", () => {
    expect(SQL).toMatch(new RegExp(`revoke all on function ${FIRMA} from public, anon, authenticated;`));
    expect(SQL).toMatch(new RegExp(`grant execute on function ${FIRMA} to authenticated;`));
  });

  it("e' una funzione NUOVA: non riscrive nessuna funzione esistente (nessuna rete-guardie da dichiarare)", () => {
    expect(SQL.match(/create or replace function /g)).toHaveLength(1);
  });

  it("la migrazione si registra e ha la sua verifica con la pulizia per identificativo", () => {
    expect(SQL).toMatch(/insert into applied_migrations \(version, name\)\s+values \('20261201000001', 'sconto_omaggio_all_incasso'\)/);
    expect(SQL).toContain("pretendi_nessun_residuo(v_foto");
    expect(SQL).toContain("delete from deleted_records where record_id = any(v_ids)");
  });
});

describe("il collegamento nel sito", () => {
  const corridoio = readFileSync("supabase/functions/operazioni-atomiche/index.ts", "utf8");
  const api = readFileSync("src/lib/api/orders.js", "utf8");
  const frasi = readFileSync("src/lib/operazioni.js", "utf8");

  it("il corridoio conosce l'operazione nuova e il sito la chiama con quel nome", () => {
    expect(corridoio).toContain('"incassa_conto_differito_con_sconto_omaggio"');
    expect(api).toContain('eseguiOperazione("incassa_conto_differito_con_sconto_omaggio"');
    expect(frasi).toContain("incassa_conto_differito_con_sconto_omaggio:");
  });

  it("sull'omaggio non parte nessun mezzo ne' nessuna divisione; l'importo e' zero", () => {
    expect(api).toMatch(/p_collected_amount: isGift \? 0/);
    expect(api).toMatch(/p_payment_method: isGift \|\| pagamenti \? null : mezzo/);
    expect(api).toMatch(/p_pagamenti: isGift \? null : pagamenti/);
  });
});
