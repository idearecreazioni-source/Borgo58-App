import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strumentoPropostaPromemoria, validaPromemoria } from "../../supabase/functions/memo-chat/promemoria";

const OGGI = "2026-12-09";
const codice = readFileSync("supabase/functions/memo-chat/index.ts", "utf8");

describe("MEMO propone un promemoria (C1)", () => {
  it("accetta titolo, data vera e ora facoltativa", () => {
    expect(validaPromemoria({ titolo: "  Chiamare   il   fornitore ", data: "2026-12-11", ora: "09:30" }, OGGI)).toEqual({
      ok: true,
      proposta: { tipo: "promemoria", titolo: "Chiamare il fornitore", data: "2026-12-11", ora: "09:30" },
    });
    expect(validaPromemoria({ titolo: "Ordine", data: OGGI }, OGGI)).toMatchObject({ ok: true, proposta: { ora: null } });
  });

  it("rifiuta e dice perché: titolo vuoto o lungo, data finta o passata, ora impossibile", () => {
    const no = (input) => validaPromemoria(input, OGGI);
    expect(no({ titolo: " ", data: "2026-12-11" }).ok).toBe(false);
    expect(no({ titolo: "x".repeat(121), data: "2026-12-11" }).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "2026-02-30" }).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "domani" }).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "2026-12-08" }).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "2026-12-11", ora: "25:00" }).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "2026-12-11", ora: 930 }).ok).toBe(false);
    expect(no(null).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "9999-12-31" }).ok).toBe(false);
    expect(no({ titolo: "Ok", data: "2028-12-09" }).ok).toBe(true);
  });

  it("toglie dal titolo i caratteri invisibili e di direzione del testo", () => {
    const esito = validaPromemoria({ titolo: "‮Chiama​ il fornitore", data: "2026-12-11" }, OGGI);
    expect(esito).toMatchObject({ ok: true, proposta: { titolo: "Chiama il fornitore" } });
  });

  it("lo strumento non scrive: la funzione online non tocca la tabella tasks", () => {
    expect(strumentoPropostaPromemoria.name).toBe("proponi_promemoria");
    expect(strumentoPropostaPromemoria.description).toContain("NON scrive niente");
    expect(codice).not.toMatch(/from\("tasks"\)\s*\.(insert|update|upsert|delete)/);
    expect(codice).toContain("proposte,");
  });
});
