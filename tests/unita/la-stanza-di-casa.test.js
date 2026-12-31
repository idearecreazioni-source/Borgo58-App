// La stanza di casa (schema `casa_privata`) non si mescola con l'azienda.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { righePerTabella } from "../../scripts/backup-verifica.mjs";
import { REGOLE_FOTO_CASA } from "../../scripts/regole-dei-file.mjs";

const CARTELLA = "supabase/migrations";
// Le sole migrazioni che possono nominare lo schema `casa_privata`.
const DI_CASA = ["20261230000003_la_stanza_di_casa.sql", "20261231000005_gli_scontrini_di_casa.sql"];
const senzaCommenti = (sql) => sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

describe("La stanza di casa", () => {
  it("nessuna funzione o vista dell'azienda la nomina", () => {
    const nomina = readdirSync(CARTELLA)
      .filter((f) => f.endsWith(".sql"))
      .filter((f) => /\bcasa_privata\b/i.test(senzaCommenti(readFileSync(`${CARTELLA}/${f}`, "utf8"))));
    expect(nomina).toEqual(DI_CASA);
  });

  it("la copia di sicurezza e le prove di ripristino la portano con sé", () => {
    for (const file of ["scripts/backup-ripristina.mjs", "scripts/casa-copia.mjs", "scripts/backup-verifica.mjs"]) {
      expect(readFileSync(file, "utf8"), file).toContain("'casa_privata'");
    }
    for (const file of ["scripts/backup.mjs", "scripts/prova-copia.mjs"]) {
      const testo = readFileSync(file, "utf8");
      expect(testo.match(/"--schema=casa_privata"/g), file).toHaveLength(2);
    }
    for (const file of ["scripts/prova-ripristina.mjs", "scripts/prova-ricostruisci.mjs"]) {
      expect(readFileSync(file, "utf8"), file).toContain("drop schema if exists casa_privata cascade");
    }
  });

  it("dopo un ripristino di Prova le foto di casa tornano apribili dal solo proprietario", () => {
    const righe = (testo) => testo.replace(/\s+/g, " ").match(/create policy casa_foto_[^;]+;/g);
    const migrazione = readFileSync(`${CARTELLA}/20261231000005_gli_scontrini_di_casa.sql`, "utf8");
    expect(righe(REGOLE_FOTO_CASA)).toHaveLength(3);
    expect(righe(REGOLE_FOTO_CASA)).toEqual(righe(migrazione));
  });

  it("le righe di casa si contano col loro nome", () => {
    const { per } = righePerTabella("COPY casa_privata.movimenti (id) FROM stdin;\na\nb\n\\.\nCOPY public.tasks (id) FROM stdin;\nc\n\\.\n");
    expect([...per]).toEqual([
      ["casa_privata.movimenti", 2],
      ["tasks", 1],
    ]);
  });
});
