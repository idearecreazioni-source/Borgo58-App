import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ORARIO_CHE_NON_ARRIVA, SQL_LAVORI_ACCESI_MA_FERMI } from "../../scripts/casa-comune.mjs";

// 🔴 25/12/2026 — la 20261115000017 si fermava su Casa con «un lavoro
// pianificato non e' sorvegliato dalla sentinella»: su Casa i lavori sono
// SPENTI fra un aggiornamento e l'altro, e il censimento
// `lavori_senza_sentinella()` conta solo quelli accesi (ogni lavoro
// sorvegliato risultava «sparito»). La cura sta negli script di Casa: la
// migrazione e il suo controllo restano interi su work e su Prova.
describe("casa:aggiorna tiene i lavori accesi ma fermi mentre girano le migrazioni", () => {
  it("li accende con un orario che non arriva mai (il 30 febbraio)", () => {
    expect(ORARIO_CHE_NON_ARRIVA).toBe("0 0 30 2 *");
    expect(SQL_LAVORI_ACCESI_MA_FERMI).toMatch(/active := true/);
    expect(SQL_LAVORI_ACCESI_MA_FERMI).toContain(ORARIO_CHE_NON_ARRIVA);
  });

  it("accende prima delle migrazioni, riferma dopo ognuna, spegne alla fine", () => {
    const t = readFileSync("scripts/casa-aggiorna.mjs", "utf8");
    const prima = t.indexOf("sql(SQL_LAVORI_ACCESI_MA_FERMI");
    const ciclo = t.indexOf("for (const nome of daApplicare)");
    const spegne = t.lastIndexOf("cron.alter_job(jobid, active := false)");
    expect(prima).toBeGreaterThan(-1);
    expect(prima).toBeLessThan(ciclo);
    expect(t.indexOf("sql(SQL_LAVORI_ACCESI_MA_FERMI", prima + 10)).toBeGreaterThan(ciclo);
    expect(spegne).toBeGreaterThan(ciclo);
  });

  it("non tocca la migrazione: il controllo resta com'e'", () => {
    const m = readFileSync("supabase/migrations/20261115000017_il_confronto_notturno_di_memo.sql", "utf8");
    expect(m).toContain("lavori_senza_sentinella()");
  });
});
