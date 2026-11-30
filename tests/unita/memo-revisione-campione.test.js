import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// MEMO libero, passo L4 (30/11/2026): la revisione a campione delle risposte. La prova vera sta nel blocco di verifica della
// migrazione (gira su Prova, con una risposta sbagliata inserita apposta); qui si controlla che la forma non cambi per sbaglio.
const sql = readFileSync(new URL("../../supabase/migrations/20261130000009_memo_l4_revisione_a_campione.sql", import.meta.url), "utf8");
const chat = readFileSync(new URL("../../supabase/functions/memo-chat/index.ts", import.meta.url), "utf8");

describe("la chat salva i numeri visti dal modello", () => {
  it("nel registro di ogni lettura libera, al centesimo, in ordine, e solo se sono al massimo 60", () => {
    expect(chat).toContain("numeri: numeriVisti.length <= 60 ? numeriVisti : null");
    expect(chat).toContain("Math.round(v * 100) / 100");
    expect(chat).toContain(".sort((a, b) => a - b)");
  });
});

describe("la revisione del lunedì", () => {
  it("rifa ogni scheda con la STESSA porta, come il titolare, dentro un blocco che si annulla", () => {
    expect(sql).toContain("public.memo_interroga(r.scheda)");
    expect(sql).toContain("raise exception using errcode = 'P0001', message = 'ZZ_RIFATTA'");
    expect(sql).toContain("json_build_object('sub', v_titolare, 'role', 'authenticated')");
  });

  it("gli esiti sono cinque e solo «diversa» in un periodo chiuso avvisa", () => {
    for (const e of ["uguale", "cambiata", "diversa", "non_rifatta", "non_confrontabile"]) expect(sql).toContain(`'${e}'`);
    expect(sql).toContain("(r.scheda ->> 'al')::date < (r.creato_il at time zone 'Europe/Rome')::date");
    expect(sql).toContain("if r.esito = 'diversa' then");
  });

  it("la prima settimana tutte, poi 5 a campione; lunedì alle 3 di Roma (cron alle 1:45 e 2:45 UTC)", () => {
    expect(sql).toContain("not exists (select 1 from memo_revisioni where eseguita_il <= now() - interval '6 days')");
    expect(sql).toContain("extract(isodow from v_roma) <> 1 or extract(hour from v_roma) <> 3");
    expect(sql).toContain("'45 1,2 * * 1'");
  });

  it("niente falsi allarmi: confronto con tolleranza, risposte troncate non confrontate, tempo massimo del giro", () => {
    expect(sql).toContain("abs(a - b) > 0.011");
    expect(sql).toContain("r.tronc = 'true'::jsonb");
    expect(sql).toContain("interval '4 minutes'");
    expect(sql).toContain("set local statement_timeout = '10min'");
  });

  it("un controllo che tace perché è rotto è il caso peggiore: avviso d'errore, battito e sentinella", () => {
    expect(sql).toContain("'memo_revisione_errore'");
    expect(sql).toContain("insert into stato_lavori (nome, ultimo_successo) values ('memo_revisione', now())");
    expect(sql).toContain("insert into lavori_sorvegliati (nome_lavoro, nome_cron, tolleranza_minuti, cosa_smette)");
  });

  it("le funzioni non sono eseguibili da chi non deve e la tabella la legge solo il titolare", () => {
    expect(sql).toContain("revoke all on function lancia_revisione_memo(boolean) from public, anon, authenticated;");
    expect(sql).toContain("revoke all on function memo_rivedi_letture_libere(timestamptz, boolean, integer, uuid) from public, anon, authenticated;");
    expect(sql).toContain("for select to authenticated using ((select is_titolare()))");
    expect(sql).toContain("revoke all on memo_revisioni from anon, authenticated;");
    expect(sql).not.toMatch(/grant (insert|update|delete|execute)/i);
  });

  it("il blocco di verifica prova la risposta sbagliata inserita apposta e non lascia residui", () => {
    expect(sql).toContain("la risposta SBAGLIATA inserita apposta non e'' stata vista");
    expect(sql).toContain("pretendi_nessun_residuo");
    expect(sql).toContain("values ('20261130000009'");
  });
});
