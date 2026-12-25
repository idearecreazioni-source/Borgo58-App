// I FILE CHE NESSUN DOCUMENTO NOMINA PIÙ — 20/08/2026.
//
// 🔴 PERCHÉ ESISTE. Fino al 20/08 cancellare un documento dall'app toglieva
// la riga e poi provava a togliere il file, **ingoiando il fallimento**. Se
// il secondo passo non riusciva, il file restava nel deposito e nessuno
// poteva più nominarlo: misurati **tre** file in questa condizione.
//
// L'ordine è stato invertito (`src/lib/api/documents.js`), quindi da oggi il
// caso non si crea più. Ma i tre di ieri restano, e dall'app non si toccano:
// serve questo comando.
//
// ⚠️ IN SOLA LETTURA, come `npm run migra`: dice cosa c'è e non tocca
// niente. Per rimuovere davvero serve `-- --conferma`, e il confronto si
// rifà dentro la stessa esecuzione — non si cancella su un elenco letto
// prima.
//
// ⚠️ E NON SI FIDA DI UN ELENCO PARZIALE: se la lettura del deposito o
// quella dei documenti non riesce, il comando SI FERMA. Cancellare
// «i file che non compaiono in un elenco che non sono riuscito a leggere»
// è il modo di perdere un documento vero.
import { createClient } from "@supabase/supabase-js";
import {
  fermati,
  interroga,
  leggiConfigurazione,
  obbligatorio,
  pretendiProgetto,
  REF_PRODUZIONE,
  titolo,
  urlApiDi,
} from "./comune.mjs";

const BUCKET = "documents";
const conferma = process.argv.includes("--conferma");

const config = leggiConfigurazione();
// ⚠️ L'indirizzo si ricava dal progetto, non da VITE_SUPABASE_URL: quella
//    serve al gestionale e puo' puntare a Prova (30/10/2026).
const url = urlApiDi(REF_PRODUZIONE);
const service = obbligatorio(config, "SERVICE_ROLE_PRODUZIONE", "docs/BACKUP.md §2");
// ⚠️ L'archivio si legge da psql e NON con la chiave di servizio, e la
// ragione è una misura del 20/08: in questo progetto `service_role` **non ha
// il permesso di leggere le tabelle di `public`** — ce l'ha solo
// `authenticated`, e sopra c'è la RLS. È una postura difensiva voluta, non
// un guasto: chi scrive uno script che legge dati passa da qui.
const dbUrl = obbligatorio(config, "DB_URL_PRODUZIONE", "docs/BACKUP.md §2");
// 🔴 Questo comando CANCELLA: prima di leggere qualunque elenco, la chiave,
//    l'indirizzo e la stringa del database devono essere tutti della
//    produzione. Un elenco letto da un progetto e una cancellazione fatta
//    su un altro toglierebbero file veri (vedi problemiDiProgetto).
pretendiProgetto(REF_PRODUZIONE, { dbUrl, apiUrl: url, chiave: service }, "Il controllo del deposito");

const sb = createClient(url, service, { auth: { persistSession: false } });

async function elenca(prefisso = "") {
  const { data, error } = await sb.storage.from(BUCKET).list(prefisso, { limit: 1000 });
  // ⚠️ Ci si ferma: un elenco corto qui diventa una cancellazione sbagliata.
  if (error) fermati(`Non riesco a leggere ${BUCKET}/${prefisso}:`, error.message);
  const trovati = [];
  for (const voce of data) {
    const completo = prefisso ? `${prefisso}/${voce.name}` : voce.name;
    // Una "cartella" non ha metadati: si riconosce così.
    if (voce.id === null) trovati.push(...(await elenca(completo)));
    else trovati.push(completo);
  }
  return trovati;
}

titolo("I file del deposito che nessun documento nomina");

const files = await elenca();
const righe = interroga(
  dbUrl,
  // 🔴 ANCHE LE FOTO DELLE SPESE «DA COLLOCARE» SONO NOMINATE (11/10/2026):
  //    vivono nello stesso deposito finche' la spesa non e' collocata, e
  //    senza questa riga `--conferma` le toglierebbe — cioe' l'originale su
  //    cui Alessio deve ancora decidere. Se la tabella non c'e' ancora (la
  //    migrazione 20261011000002 non e' applicata) la richiesta fallisce e lo
  //    script si ferma: meglio fermi che un elenco corto.
  // 🔴 E LE IMMAGINI DELLE SEGNALAZIONI (28/10/2026, 20261028000004): per
  //    la stessa ragione, senza questa riga `--conferma` toglierebbe
  //    l'immagine di un difetto ancora da correggere.
  // 🔴 E GLI ALLEGATI DELLA POSTA (31/10/2026): `posta-in-arrivo` li salva
  //    nello stesso deposito (`documents/posta/…`) e li nomina solo in
  //    `posta_allegati`. Senza questa riga `--conferma` toglierebbe gli
  //    allegati delle e-mail ancora da archiviare. Una prova
  //    (`tests/unita/deposito-orfani.test.js`) controlla che ogni colonna
  //    `*_path` delle migrazioni sia nominata qui.
  "select storage_path from documents where storage_path is not null " +
    "union select foto_path from spese_da_collocare where foto_path is not null " +
  "union select foto_path from da_sistemare where foto_path is not null " +
    "union select immagine_path from segnalazioni where immagine_path is not null " +
    "union select storage_path from posta_allegati where storage_path is not null;"
)
  .split(String.fromCharCode(10))
  .map((r) => r.trim())
  .filter(Boolean);

const nominati = new Set(righe);
const orfani = files.filter((f) => !nominati.has(f));

// ⚠️ Un deposito pieno che nessuno nomina non è «tutto orfano»: è una
// lettura sbagliata (un altro database, una tabella svuotata per errore).
// Ci si ferma invece di proporre di togliere tutto.
if (files.length > 0 && nominati.size === 0) {
  fermati(
    `Il deposito ha ${files.length} file ma nessuna riga del database ne nomina uno.`,
    "Non e' credibile: mi fermo invece di considerarli tutti orfani.",
    "Non ho tolto niente."
  );
}

console.log(`  file nel deposito: ${files.length}`);
console.log(`  documenti che ne nominano uno: ${nominati.size}`);
console.log(`  file che nessuno nomina: ${orfani.length}`);

if (orfani.length === 0) {
  console.log("\n  Niente da togliere.");
  process.exit(0);
}

console.log("");
for (const f of orfani) console.log(`    · ${f}`);

if (!conferma) {
  console.log("\n  Nessuna modifica fatta: questa e' la modalita' di sola lettura.");
  console.log("  Per toglierli davvero: npm run deposito:orfani -- --conferma");
  console.log("\n  ⚠️ Prima di farlo: `npm run backup`. Un file tolto da qui non torna,");
  console.log("     e questi file NON sono nel gestionale — sono solo nel deposito.");
  process.exit(0);
}

console.log("\n── Li tolgo");
const { error: e2 } = await sb.storage.from(BUCKET).remove(orfani);
if (e2) fermati("La rimozione non e' riuscita:", e2.message);

// ⚠️ Si RIMISURA invece di dichiarare «fatto»: è la stessa regola delle
// migrazioni — i numeri veri dopo, non la promessa di prima.
const dopo = await elenca();
const restati = dopo.filter((f) => !nominati.has(f));
console.log(`\n── Com'e' andata`);
console.log(`  file nel deposito: ${files.length} → ${dopo.length}`);
console.log(`  file che nessuno nomina: ${orfani.length} → ${restati.length}`);
if (restati.length > 0) {
  fermati("Alcuni file non sono stati tolti:", ...restati.map((f) => `  · ${f}`));
}
