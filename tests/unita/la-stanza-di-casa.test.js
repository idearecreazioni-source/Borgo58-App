// La stanza di casa (schema `casa_privata`) non si mescola con l'azienda.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { righePerTabella } from "../../scripts/backup-verifica.mjs";
import { REGOLE_FOTO_CASA } from "../../scripts/regole-dei-file.mjs";
import { attesiSenzaCasa, senzaDatiDiCasa } from "../../scripts/senza-casa.mjs";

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

  it("su Prova non arriva nessuna riga di casa, il resto sì", () => {
    for (const a of ["\n", "\r\n"]) {
      const sql = [
        "COPY casa_privata.movimenti (id, importo) FROM stdin;", "segreto-1\t10", "segreto-2\t20", "\\.", "",
        "COPY casa_privata.rate (id) FROM stdin;", "\\.", "",
        "COPY public.tasks (id) FROM stdin;", "azienda-1", "\\.", "",
        "COPY casa_privata.scontrini (id) FROM stdin;", "segreto-3", "\\.", "",
      ].join(a);
      const uscita = senzaDatiDiCasa(sql);
      expect(uscita).not.toContain("segreto");
      expect(uscita).not.toContain("casa_privata");
      expect(uscita).toContain(["COPY public.tasks (id) FROM stdin;", "azienda-1", "\\."].join(a));
    }
    expect([...attesiSenzaCasa(new Map([["casa_privata.movimenti", 2], ["tasks", 1]]))]).toEqual([
      ["casa_privata.movimenti", 0],
      ["tasks", 1],
    ]);
    for (const file of ["scripts/prova-ripristina.mjs", "scripts/backup-ripristina.mjs"]) {
      expect(readFileSync(file, "utf8"), file).toContain("senzaDatiDiCasa(");
    }
    expect(() => senzaDatiDiCasa("COPY casa_privata.movimenti (id) FROM stdin;\nsegreto\n")).toThrow("incompleto");
  });

  it("le righe di casa si contano col loro nome", () => {
    const { per } = righePerTabella("COPY casa_privata.movimenti (id) FROM stdin;\na\nb\n\\.\nCOPY public.tasks (id) FROM stdin;\nc\n\\.\n");
    expect([...per]).toEqual([
      ["casa_privata.movimenti", 2],
      ["tasks", 1],
    ]);
  });
});
