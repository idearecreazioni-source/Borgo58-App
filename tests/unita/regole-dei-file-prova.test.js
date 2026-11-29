import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NOMI_REGOLE_DEI_FILE, REGOLE_DEI_FILE } from "../../scripts/regole-dei-file.mjs";

// Il ripristino di Prova (`drop schema public cascade`) porta via le quattro regole dei file del deposito documenti,
// che stanno su storage.objects e usano is_titolare(). Il 29/11/2026 le prove di deposito e segnalazioni cadevano per
// questo. Qui si tiene fermo che (1) il ripristino le rimette e (2) sono IDENTICHE a quelle della migrazione vera.
const RIPRISTINA = readFileSync("scripts/prova-ripristina.mjs", "utf8");
const MIGRAZIONE = readFileSync("supabase/migrations/20260910000003_il_deposito_dei_documenti_riapre.sql", "utf8");

const normalizza = (t) => t.replace(/--[^\n]*/g, "").replace(/"/g, "").replace(/\s+/g, " ").toLowerCase();

describe("le regole dei file dopo il ripristino di Prova", () => {
  it("🔴 il ripristino le rimette, dopo che la forma del database è tornata (serve is_titolare)", () => {
    const dopoSchema = RIPRISTINA.search(/if \(file === ["']01_schema\.sql["']\)/);
    const rimonta = RIPRISTINA.indexOf("sql(REGOLE_DEI_FILE");
    expect(dopoSchema).toBeGreaterThan(-1);
    expect(rimonta).toBeGreaterThan(dopoSchema);
  });

  it("sono quattro, solo per il titolare e solo per il bucket documents", () => {
    for (const nome of NOMI_REGOLE_DEI_FILE) {
      expect(REGOLE_DEI_FILE).toContain(`create policy ${nome} on storage.objects`);
      expect(REGOLE_DEI_FILE).toContain(`drop policy if exists ${nome} on storage.objects`);
    }
    expect(REGOLE_DEI_FILE.match(/create policy/g)).toHaveLength(4);
    expect(REGOLE_DEI_FILE.match(/bucket_id = 'documents' and \(select is_titolare\(\)\)/g)).toHaveLength(5);
    expect(REGOLE_DEI_FILE).not.toMatch(/to (public|anon|service_role)/i);
  });

  it("sono uguali, regola per regola, a quelle della migrazione che le crea", () => {
    const m = normalizza(MIGRAZIONE);
    const mia = normalizza(REGOLE_DEI_FILE);
    for (const nome of NOMI_REGOLE_DEI_FILE) {
      const da = m.indexOf(`create policy ${nome} on storage.objects`);
      expect(da, nome).toBeGreaterThan(-1);
      const fine = m.indexOf(";", da);
      const nellaMigrazione = m.slice(da, fine);
      // La migrazione scrive le regole con «for … to authenticated» e le clausole nello stesso ordine.
      const miaDa = mia.indexOf(`create policy ${nome} on storage.objects`);
      const miaRegola = mia.slice(miaDa, mia.indexOf(";", miaDa));
      expect(miaRegola, nome).toBe(nellaMigrazione.replace(/\s+/g, " "));
    }
  });
});
