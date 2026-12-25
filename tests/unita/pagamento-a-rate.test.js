import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// =====================================================================
// LA FATTURA PAGATA A RATE — 24/12/2026 (es. Klarna con la carta aziendale)
// =====================================================================
// Caso vero: DEGHI 862639, 177,50 €, rimborsata in 6 rate per 186,04 €
// (8,54 € di costo Klarna). Il comportamento sul database (rate in prima
// nota, saldo, uscite attese, abbinamento banca, quadratura) lo prova il
// blocco di verifica DENTRO la migrazione 20261224000001, quando gira su
// Prova. Qui: i calcoli del modulo e il testo/collegamenti che si leggono
// senza eseguire niente.

const spie = vi.hoisted(() => ({ operazione: null }));

vi.mock("../../src/lib/operazioni", () => ({
  eseguiOperazione: vi.fn(async (nome, parametri) => {
    spie.operazione = [nome, parametri];
    return "id";
  }),
}));
vi.mock("../../src/lib/supabase", () => ({ supabase: {} }));

import { markInvoicePaidInRate } from "../../src/lib/api/supplierInvoices";
import {
  aggiungiMesi,
  controllaRate,
  eFatturaPagataARate,
  proponiRate,
} from "../../src/lib/calcoli/pagamentoARate";
import { etichettaPagamento } from "../../src/lib/calcoli/fatturaAnticipo";

const migrazione = readFileSync("supabase/migrations/20261224000001_la_fattura_pagata_a_rate.sql", "utf8");
const corridoio = readFileSync("supabase/functions/operazioni-atomiche/index.ts", "utf8");

beforeEach(() => {
  spie.operazione = null;
});

describe("aggiungiMesi", () => {
  it("non scivola al mese dopo", () => {
    expect(aggiungiMesi("2027-01-31", 1)).toBe("2027-02-28");
    expect(aggiungiMesi("2028-01-31", 1)).toBe("2028-02-29");
    expect(aggiungiMesi("2026-12-24", 1)).toBe("2027-01-24");
    expect(aggiungiMesi("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("una data sbagliata non dà una data", () => {
    expect(aggiungiMesi("", 1)).toBe("");
    expect(aggiungiMesi("24/12/2026", 1)).toBe("");
  });
});

describe("proponiRate: il caso Deghi", () => {
  const rate = proponiRate({ dovuto: 177.5, costoExtra: 8.54, numeroRate: 6, primaData: "2026-12-24" });

  it("sei rate che sommano 186,04: i centesimi che avanzano vanno sull'ultima", () => {
    expect(rate.map((r) => r.importo)).toEqual(["31.00", "31.00", "31.00", "31.00", "31.00", "31.04"]);
    const somma = rate.reduce((s, r) => s + Math.round(Number(r.importo) * 100), 0);
    expect(somma).toBe(18604);
  });
  it("una al mese dalla prima data", () => {
    expect(rate.map((r) => r.data)).toEqual([
      "2026-12-24", "2027-01-24", "2027-02-24", "2027-03-24", "2027-04-24", "2027-05-24",
    ]);
  });
  it("senza costo extra le rate sommano la sola fattura", () => {
    const r = proponiRate({ dovuto: 100, numeroRate: 3, primaData: "2026-12-01" });
    expect(r.map((x) => x.importo)).toEqual(["33.33", "33.33", "33.34"]);
  });
  it("dati che non bastano: nessuna rata, non rate inventate", () => {
    expect(proponiRate({ dovuto: 100, numeroRate: 1, primaData: "2026-12-01" })).toEqual([]);
    expect(proponiRate({ dovuto: 100, numeroRate: 61, primaData: "2026-12-01" })).toEqual([]);
    expect(proponiRate({ dovuto: 0, numeroRate: 3, primaData: "2026-12-01" })).toEqual([]);
    expect(proponiRate({ dovuto: 100, numeroRate: 3, primaData: "" })).toEqual([]);
    expect(proponiRate({ dovuto: 100, numeroRate: "tre", primaData: "2026-12-01" })).toEqual([]);
  });
});

describe("controllaRate", () => {
  const buone = proponiRate({ dovuto: 177.5, costoExtra: 8.54, numeroRate: 6, primaData: "2026-12-24" });

  it("le rate proposte tornano", () => {
    const c = controllaRate({ rate: buone, dovuto: 177.5, costoExtra: 8.54 });
    expect(c.ok).toBe(true);
    expect(c.somma).toBe(186.04);
    expect(c.atteso).toBe(186.04);
    expect(c.problema).toBeNull();
  });
  it("una rata ritoccata a mano: dice di quanto sbaglia, in un verso e nell'altro", () => {
    const meno = buone.map((r, i) => (i === 0 ? { ...r, importo: "30.00" } : r));
    expect(controllaRate({ rate: meno, dovuto: 177.5, costoExtra: 8.54 }).problema).toBe(
      "Le rate sono 1,00 € meno del dovuto."
    );
    const piu = buone.map((r, i) => (i === 0 ? { ...r, importo: "31.50" } : r));
    expect(controllaRate({ rate: piu, dovuto: 177.5, costoExtra: 8.54 }).problema).toBe(
      "Le rate sono 0,50 € più del dovuto."
    );
  });
  it("senza costo extra dichiarato le rate di 186,04 sono 8,54 € in più", () => {
    const c = controllaRate({ rate: buone, dovuto: 177.5, costoExtra: 0 });
    expect(c.ok).toBe(false);
    expect(c.differenza).toBe(-8.54);
  });
  it("una rata senza data, o a zero, non passa", () => {
    expect(controllaRate({ rate: buone.map((r, i) => (i === 2 ? { ...r, data: "" } : r)), dovuto: 177.5, costoExtra: 8.54 }).ok).toBe(false);
    expect(controllaRate({ rate: buone.map((r, i) => (i === 2 ? { ...r, importo: "0" } : r)), dovuto: 177.5, costoExtra: 8.54 }).ok).toBe(false);
  });
  it("una rata sola non è un pagamento a rate", () => {
    expect(controllaRate({ rate: [{ data: "2026-12-24", importo: "186.04" }], dovuto: 177.5, costoExtra: 8.54 }).ok).toBe(false);
  });
  it("i centesimi non fanno errori di virgola mobile", () => {
    const rate = Array.from({ length: 10 }, (_, i) => ({ data: `2027-0${(i % 9) + 1}-10`, importo: "0.10" }));
    expect(controllaRate({ rate, dovuto: 1, costoExtra: 0 }).ok).toBe(true);
  });
});

describe("la chiamata al database", () => {
  it("passa le rate, il costo extra e chi ha anticipato alla funzione del corridoio", async () => {
    await markInvoicePaidInRate("fat-1", {
      rate: [{ data: "2026-12-24", importo: "93.02" }, { data: "2027-01-24", importo: "93.02" }],
      costoExtra: "8.54",
      finanziatore: "  Klarna ",
    });
    expect(spie.operazione).toEqual([
      "paga_fattura_a_rate",
      {
        p_invoice_id: "fat-1",
        p_rate: [{ data: "2026-12-24", importo: 93.02 }, { data: "2027-01-24", importo: 93.02 }],
        p_costo_extra: 8.54,
        p_finanziatore: "Klarna",
      },
    ]);
  });
});

describe("come si legge una fattura pagata a rate", () => {
  it("«pagata a rate», non il nome di un metodo che non c'è", () => {
    expect(etichettaPagamento({ status: "pagata", payment_method: "a_rate" }, () => "boh")).toBe("pagata a rate");
    expect(eFatturaPagataARate({ status: "pagata", payment_method: "a_rate" })).toBe(true);
    expect(eFatturaPagataARate({ status: "da_pagare", payment_method: "a_rate" })).toBe(false);
    expect(eFatturaPagataARate({ status: "pagata", payment_method: "bonifico" })).toBe(false);
  });
});

describe("la migrazione (letta, non eseguita)", () => {
  it("la funzione ha il suo portiere e non è aperta ad anon", () => {
    const corpo = migrazione.slice(migrazione.indexOf("create or replace function paga_fattura_a_rate"));
    expect(corpo.slice(0, 1500)).toMatch(/if not is_titolare\(\) then/);
    expect(migrazione).toMatch(/revoke all on function paga_fattura_a_rate\(uuid, jsonb, numeric, text\) from public, anon, authenticated/);
    expect(migrazione).toMatch(/grant execute on function paga_fattura_a_rate\(uuid, jsonb, numeric, text\) to authenticated/);
  });
  it("la tabella del piano è del titolare, con la sicurezza a righe accesa", () => {
    expect(migrazione).toMatch(/alter table pagamenti_a_rate enable row level security/);
    expect(migrazione).toMatch(/for all using \(\(select is_titolare\(\)\)\) with check \(\(select is_titolare\(\)\)\)/);
    expect(migrazione).toMatch(/revoke all on table pagamenti_a_rate from public, anon/);
  });
  it("il pagamento in un colpo solo NON è toccato: la funzione vecchia non è ridefinita", () => {
    expect(migrazione).not.toMatch(/function pay_supplier_invoice/);
  });
  it("la fattura a rate non scrive l'uscita unica", () => {
    const corpo = migrazione.slice(
      migrazione.indexOf("create or replace function paga_fattura_a_rate"),
      migrazione.indexOf("comment on function paga_fattura_a_rate")
    );
    expect(corpo).not.toMatch(/supplier_invoice_id\s*\)/);
    expect(corpo).toMatch(/pagamento_a_rate_id/);
  });
  it("niente doppio costo nei numeri fiscali: le rate escono dalle uscite libere, il costo extra e' a se'", () => {
    const minuscola = migrazione.toLowerCase();
    const fiscale = minuscola.slice(minuscola.indexOf("function public.rettifiche_fiscali"), minuscola.indexOf("function public.vieta_delete_movimento_con_documento"));
    expect(fiscale.match(/m\.pagamento_a_rate_id is null/g)?.length).toBe(2);
    expect(fiscale).toMatch(/from pagamenti_a_rate p/);
    expect(fiscale).toMatch(/'costo_rate'/);
  });
  it("una rata non e' anche il pagamento unico, non si cancella e non cambia importo", () => {
    expect(migrazione).toMatch(/cash_movements_rata_non_e_pagamento_unico/);
    expect(migrazione).toMatch(/old\.pagamento_a_rate_id is not null and new\.amount is distinct from old\.amount/);
    expect(migrazione).toMatch(/if old\.pagamento_a_rate_id is not null then/);
    expect(migrazione).toMatch(/revoke insert, update, delete on table pagamenti_a_rate from authenticated/);
  });
  it("il corridoio conosce l'operazione, con la sua frase per chi legge l'errore", () => {
    expect(corridoio).toMatch(/"paga_fattura_a_rate"/);
    expect(readFileSync("src/lib/operazioni.js", "utf8")).toMatch(/paga_fattura_a_rate: "registrare il pagamento a rate"/);
  });
});
