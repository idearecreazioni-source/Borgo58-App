// I pezzi comuni ai comandi di Casa (31/10/2026): riconoscere il database
// di Casa, parlargli senza psql installato, leggerne le chiavi senza
// stamparle. Le barriere vere stanno in comune.mjs (`soloCasa`); qui c'e'
// la seconda meta': il Docker deve essere quello del PC, il contenitore
// quello di Casa, e la porta pubblicata proprio quella di Casa.

import { spawnSync } from "node:child_process";
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PORTA_API_CASA, PORTA_DB_CASA, REF_PRODUZIONE, REF_PROVA, fermati, soloCasa } from "./comune.mjs";
import { INDIRIZZI_PREDEFINITI } from "./indirizzi-accesso.mjs";

// ⚠️ Fissa, non da variabile d'ambiente: e' la cartella da cui si accende
// Casa e dove sta la sua chiave di firma (revisione ecc:security-reviewer).
export const CARTELLA = "C:/Casa";
export const CONTENITORE = "supabase_db_casa";
export const CONTENITORE_API = "supabase_kong_casa";
export const VERSIONE_CLI = "2.122.0";
// La password `postgres` del Supabase locale e' quella di fabbrica: il
// database risponde solo dal PC, e la stringa serve alla barriera.
export const URL_CASA = soloCasa(`postgresql://postgres:postgres@127.0.0.1:${PORTA_DB_CASA}/postgres`);

// 🔴 L'INDIRIZZO DI CASA (fase 2, 31/10/2026): https://<pc>.ts.net:8443,
// servito da Tailscale (solo dentro la rete Tailscale di Alessio, con un
// certificato vero). La 443 e' gia' del gestionale di sviluppo
// (telefono.mjs, dev-prova.mjs): Casa ha la sua porta, e non la cambia
// MAI — l'app sull'iPhone e la sua coda vivono sotto quell'indirizzo.
// Dietro, il server di Casa (casa-sito.mjs) ascolta solo sul PC, dentro il
// blocco di porte chiuso dal firewall.
export const PORTA_HTTPS_CASA = 8443;
export const PORTA_SITO_CASA = 44325;
export const TAILSCALE = process.platform === "win32" ? "C:/Program Files/Tailscale/tailscale.exe" : "tailscale";

/** Il nome del PC nella rete Tailscale, senza il punto finale; "" se non c'e'. */
export function nomeTailscaleSeCe() {
  const r = spawnSync(TAILSCALE, ["status", "--json"], { encoding: "utf8" });
  try {
    const nome = String(JSON.parse(r.stdout).Self?.DNSName || "").replace(/\.$/, "");
    return /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(nome) ? nome : "";
  } catch {
    return "";
  }
}

/** Come sopra, ma si ferma se Tailscale non risponde. */
export function nomeTailscale() {
  const nome = nomeTailscaleSeCe();
  if (!nome) fermati("Tailscale non risponde o il PC non ha un nome .ts.net.", "Apri Tailscale e controlla di essere collegato.");
  return nome;
}

export const indirizzoDiCasa = () => `https://${nomeTailscale()}:${PORTA_HTTPS_CASA}`;

/** Tailscale manda gia' la 8443 al server di Casa? */
export function tailscaleVersoCasa() {
  const r = spawnSync(TAILSCALE, ["serve", "status", "--json"], { encoding: "utf8" });
  try {
    const web = JSON.parse(r.stdout || "{}").Web || {};
    const voce = web[`${nomeTailscale()}:${PORTA_HTTPS_CASA}`];
    return voce?.Handlers?.["/"]?.Proxy === `http://127.0.0.1:${PORTA_SITO_CASA}`;
  } catch {
    return false;
  }
}

/** Fa mandare la 8443 al server di Casa. Non tocca le altre porte. */
export function apriTailscaleVersoCasa() {
  if (tailscaleVersoCasa()) return;
  const r = spawnSync(TAILSCALE, ["serve", "--bg", `--https=${PORTA_HTTPS_CASA}`, `http://127.0.0.1:${PORTA_SITO_CASA}`], { encoding: "utf8" });
  if (r.status !== 0 || !tailscaleVersoCasa()) {
    fermati("Tailscale non ha accettato l'indirizzo di Casa:", (r.stderr || r.stdout || "").trim());
  }
}

/** I due progetti del cloud che Casa non deve mai raggiungere. */
export const CLOUD = [REF_PRODUZIONE, REF_PROVA];

// Gli utenti di Casa sono quelli che l'app prova all'accesso: se un giorno
// gli indirizzi cambiano, cambiano in un posto solo.
export const TITOLARE = INDIRIZZI_PREDEFINITI.titolare;
export const STAFF = INDIRIZZI_PREDEFINITI.staff;

/** Le versioni di tutte le migrazioni del repository, in ordine. */
export function versioniDelleMigrazioni() {
  return readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => f.slice(0, 14));
}

export function docker(argomenti, ingresso) {
  const r = spawnSync("docker", argomenti, { encoding: "utf8", input: ingresso, maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, uscita: (r.stdout || "") + (r.stderr || ""), stdout: (r.stdout || "").trim() };
}

/** psql dentro il contenitore di Casa; la SQL arriva dall'ingresso standard. */
export function psql(sql, { atomica = true, opzioni = "", utente = "postgres" } = {}) {
  const argomenti = ["exec", "-i", ...(opzioni ? ["-e", `PGOPTIONS=${opzioni}`] : []), CONTENITORE, "psql", "-U", utente, "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-q"];
  if (atomica) argomenti.push("--single-transaction");
  return docker(argomenti, sql);
}

/**
 * Solo le righe che spiegano l'errore. ⚠️ psql, quando si ferma, ripete la
 * riga della SQL («LINE 1: …»): per il Vault quella riga contiene la parola
 * d'ordine, e non deve finire a schermo ne' in un registro.
 */
export const soloLErrore = (uscita) =>
  uscita.split(/\r?\n/).filter((l) => /^(psql:.*)?(ERROR|DETAIL|HINT|CONTEXT):/.test(l.trim())).join("\n").trim() || "(nessun dettaglio)";

/**
 * 🔴 I LAVORI PIANIFICATI DURANTE UN AGGIORNAMENTO (25/12/2026).
 * Su Casa i lavori restano SPENTI fra un aggiornamento e l'altro. Ma alcune
 * migrazioni nuove, nella loro verifica, controllano che il censimento dei
 * lavori sorvegliati torni (`lavori_senza_sentinella()`, che conta solo i
 * lavori ACCESI): con tutto spento dicono «sparito» per ogni lavoro e la
 * migrazione si ferma (successo con la 20261115000017). Come in
 * `casa-costruisci`, allora, i lavori si tengono accesi con un orario che
 * non arriva mai — il 30 febbraio — mentre le migrazioni girano, e si
 * spengono alla fine. La migrazione NON si tocca: il controllo resta
 * intero su work e su Prova.
 */
export const ORARIO_CHE_NON_ARRIVA = "0 0 30 2 *";
export const SQL_LAVORI_ACCESI_MA_FERMI = `
do $riposo$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.alter_job(jobid, active := true, schedule := '${ORARIO_CHE_NON_ARRIVA}') from cron.job;
  end if;
end $riposo$;`;

export function sql(comando, descrizione, opzioni = {}) {
  const r = psql(comando, opzioni);
  if (!r.ok) fermati(`${descrizione} non e' riuscito:`, soloLErrore(r.uscita));
  return r.stdout;
}

/**
 * Si ferma se Docker non e' quello del PC, se non risponde, se il
 * contenitore non e' acceso o non e' quello di Casa.
 * ⚠️ `docker exec` segue DOCKER_HOST e il contesto attivo: puntati a un
 * motore remoto agirebbero su un contenitore con lo stesso nome altrove.
 */
export function pretendiCasa() {
  if (process.env.DOCKER_HOST) fermati("FERMO: DOCKER_HOST e' impostata. I comandi di Casa lavorano solo col Docker del PC.");
  const contesto = docker(["context", "show"]).stdout;
  if (contesto && !["default", "desktop-linux"].includes(contesto)) {
    fermati(`FERMO: il contesto Docker attivo e' «${contesto}», non quello del PC.`);
  }
  if (!docker(["info", "--format", "{{.ServerVersion}}"]).ok) {
    fermati("Docker non risponde.", "Apri Docker Desktop, aspetta «Engine running» e rilancia.");
  }
  const stato = docker(["inspect", "-f", "{{.State.Running}}", CONTENITORE]);
  if (!stato.ok || stato.stdout !== "true") {
    fermati(`Il contenitore ${CONTENITORE} non e' acceso.`, "Accendi Casa con:  npm run casa:accendi");
  }
  const porta = docker(["port", CONTENITORE, "5432/tcp"]).stdout;
  if (!porta || !porta.split(/\r?\n/).every((r) => r.endsWith(`:${PORTA_DB_CASA}`))) {
    fermati(`FERMO: ${CONTENITORE} non pubblica la porta di Casa (${PORTA_DB_CASA}). Non ho scritto niente.`);
  }
}

/**
 * 🔴 CASA RISPONDE SOLO AL PC. Il database ha la password di fabbrica
 * `postgres` ed e' superutente: se rispondesse alla rete di casa, chiunque
 * ci sia sopra potrebbe leggerlo tutto.
 *
 * ⚠️ Misurato il 31/10: Docker Desktop su Windows pubblica le porte su
 * 0.0.0.0 anche con `"ip": "127.0.0.1"` nel Docker Engine (un contenitore
 * di prova appena creato, stesso risultato), e Supabase CLI non ha
 * un'opzione per l'indirizzo. La chiusura vera e' quindi nel firewall di
 * Windows: una regola di BLOCCO in entrata sulle porte di Casa, che vince
 * su qualunque «Consenti» dato a Docker. Il firewall non filtra le
 * connessioni del PC con se stesso: da qui Casa funziona.
 */
export const REGOLA_FIREWALL = "Casa - blocco dalla rete";
export const PORTE_FIREWALL = "44320-44329";

/** Le porte di Casa pubblicate oltre il PC, come le dice Docker. */
export function porteOltreIlPC() {
  const aperte = [];
  for (const [contenitore, interna] of [[CONTENITORE, "5432/tcp"], [CONTENITORE_API, "8000/tcp"]]) {
    for (const riga of docker(["port", contenitore, interna]).stdout.split(/\r?\n/).filter(Boolean)) {
      if (!/^(127\.0\.0\.1|\[::1\]):/.test(riga)) aperte.push(`${contenitore} su ${riga}`);
    }
  }
  return aperte;
}

/** C'e' la regola di blocco, accesa, in entrata, sulle porte di Casa? */
export function bloccoNelFirewall() {
  const comando =
    `$r = Get-NetFirewallRule -DisplayName '${REGOLA_FIREWALL}' -ErrorAction SilentlyContinue | ` +
    "Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' }; " +
    "if ($r) { ($r | Get-NetFirewallPortFilter).LocalPort -join ',' }";
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", comando], { encoding: "utf8" });
  return (r.stdout || "").trim().split(",").includes(PORTE_FIREWALL);
}

/** Problemi di esposizione: porte oltre il PC e nessun blocco nel firewall. */
export function esposizioneAllaRete() {
  const aperte = porteOltreIlPC();
  if (aperte.length === 0 || bloccoNelFirewall()) return [];
  return [`Casa risponde a tutta la rete (${aperte.join("; ")}) e manca la regola «${REGOLA_FIREWALL}» nel firewall`];
}

/**
 * Indirizzo e chiavi di Casa, letti da `supabase status` e mai stampati.
 * ⚠️ La chiave di fabbrica di Supabase locale e' pubblica (HS256,
 * «supabase-demo»): si pretende la chiave propria di Casa (ES256, da
 * signing_keys.json).
 */
export function leggiChiavi() {
  const st = spawnSync("npx", ["--yes", "--prefer-offline", `supabase@${VERSIONE_CLI}`, "status", "-o", "json"], {
    cwd: CARTELLA,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  let s;
  try {
    s = JSON.parse(st.stdout.slice(st.stdout.indexOf("{")));
  } catch {
    fermati("Non riesco a leggere lo stato di Casa.", (st.stderr || "").trim().split("\n").slice(-4).join("\n  "));
  }
  const api = String(s.API_URL || "").replace(/\/$/, "");
  if (api !== `http://127.0.0.1:${PORTA_API_CASA}`) fermati(`FERMO: l'API di Casa non e' sul PC (${api}).`);
  for (const [nome, k] of [["ANON_KEY", s.ANON_KEY], ["SERVICE_ROLE_KEY", s.SERVICE_ROLE_KEY]]) {
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k || "")) fermati(`La chiave ${nome} di Casa ha una forma inattesa.`);
    const { alg } = JSON.parse(Buffer.from(k.split(".")[0], "base64url").toString("utf8"));
    if (alg !== "ES256") {
      fermati(
        `FERMO: la chiave ${nome} di Casa e' firmata con ${alg}, non con la chiave propria (ES256).`,
        `Controlla signing_keys_path in ${CARTELLA}/supabase/config.toml e riaccendi Casa.`
      );
    }
  }
  return { api, anon: s.ANON_KEY, servizio: s.SERVICE_ROLE_KEY };
}

/**
 * 🔴 NIENTE CLOUD DENTRO CASA (richiesta della chat madre, 31/10/2026).
 * Dopo la costruzione nel database di Casa non deve restare l'indirizzo
 * della produzione ne' quello di Prova — ne' nelle funzioni, ne' nei lavori
 * pianificati, ne' nel Vault, ne' nelle impostazioni del database.
 * Restituisce dove li trova, vuoto se e' pulito.
 */
export function sqlResiduiDelCloud(refs) {
  const elenco = refs.map((r) => `'%${r}%'`).join(", ");
  return `
select 'funzione ' || n.nspname || '.' || p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname not in ('pg_catalog', 'information_schema')
   and p.prosrc like any (array[${elenco}])
union all
select 'lavoro pianificato ' || jobname from cron.job where command like any (array[${elenco}])
union all
select 'Vault ' || name from vault.decrypted_secrets where decrypted_secret like any (array[${elenco}])
union all
select 'impostazione del database' from pg_db_role_setting where array_to_string(setconfig, ' ') like any (array[${elenco}])
order by 1;`;
}

/**
 * 🔴 IL BLOCCO DENTRO IL DATABASE (revisione ecc:security-reviewer, 31/10).
 * Ogni chiamata in uscita di pg_net passa da `net.http_request_queue`: un
 * trigger scarta in silenzio (con un avviso nel registro di Postgres) le
 * righe che puntano alla produzione o a Prova. Scartare e non fermare e'
 * voluto: un'azione del gestionale che manda anche una notifica non deve
 * fallire su Casa, deve solo non mandarla. ⚠️ Vive nel database, quindi
 * sopravvive ai riavvii — a differenza di /etc/hosts.
 */
export function sqlBloccoDelCloud(refs) {
  return `
create schema if not exists casa;
revoke all on schema casa from public;
create or replace function casa.niente_cloud() returns trigger
language plpgsql as $niente$
begin
  if new.url ~ '(${refs.join("|")})' then
    raise warning 'Casa: chiamata verso il cloud scartata (%)', new.url;
    return null;
  end if;
  return new;
end
$niente$;
drop trigger if exists casa_niente_cloud on net.http_request_queue;
create trigger casa_niente_cloud before insert on net.http_request_queue
  for each row execute function casa.niente_cloud();`;
}

/** Mette il blocco, se pg_net c'e' gia'. Restituisce true se ora c'e'. */
export function bloccaIlCloudNelDatabase(refs) {
  if (sql("select to_regclass('net.http_request_queue') is not null;", "Il controllo di pg_net") !== "t") return false;
  if (bloccoNelDatabase()) return true;
  sql(sqlBloccoDelCloud(refs), "Il blocco del cloud nel database", { utente: "supabase_admin" });
  return bloccoNelDatabase();
}

export function bloccoNelDatabase() {
  return (
    sql(
      "select exists (select 1 from pg_trigger where tgname = 'casa_niente_cloud' and tgrelid = to_regclass('net.http_request_queue') and tgenabled <> 'D');",
      "Il controllo del blocco"
    ) === "t"
  );
}

/**
 * 🔴 LE PORTE VERSO IL CLOUD, seconda protezione. Dentro il contenitore del
 * database i nomi della produzione e di Prova portano a 0.0.0.0.
 * ⚠️ Misurato il 31/10: /etc/hosts torna quello di fabbrica a ogni riavvio
 * del contenitore. Si richiude a ogni accensione (`casa:accendi`) e la
 * verifica lo controlla. ⚠️ La prima protezione e' il blocco nel database
 * (casa.niente_cloud): questa copre solo i nomi elencati qui sotto.
 */
export const nomiDelCloud = (refs) =>
  refs.flatMap((ref) => [`${ref}.supabase.co`, `db.${ref}.supabase.co`, `${ref}.functions.supabase.co`]);

// ⚠️ Misurato il 01/11 nel contenitore delle funzioni: `db.<ref>.supabase.co`
// ha solo un indirizzo IPv6, e con la sola riga 0.0.0.0 il nome si
// risolveva ancora via DNS in IPv6. Ogni nome si chiude su tutte e due.
const INDIRIZZI_CHIUSI = ["0.0.0.0", "::"];

export function chiudiIlCloud(refs, contenitore = CONTENITORE) {
  // Un nome alla volta: se l'elenco cresce, i nomi nuovi si aggiungono anche
  // a un /etc/hosts gia' chiuso.
  const comandi = nomiDelCloud(refs)
    .flatMap((n) => INDIRIZZI_CHIUSI.map((ip) => `grep -qx '${ip} ${n}' /etc/hosts || echo '${ip} ${n}' >> /etc/hosts`))
    .join("; ");
  const r = docker(["exec", "-u", "root", contenitore, "sh", "-c", comandi]);
  if (!r.ok) fermati("Non sono riuscito a chiudere le porte verso il cloud:", r.uscita.trim());
}

/**
 * I nomi del cloud che dal contenitore (di solito il database) portano
 * ancora da qualche parte: chiuso vuol dire che OGNI indirizzo che il nome
 * da' e' uno di INDIRIZZI_CHIUSI. ⚠️ Servono tutte e due le domande:
 * misurato nel contenitore delle funzioni, l'IPv6 del DNS lo mostrava solo
 * `getent hosts`, mentre `getent ahosts` diceva gia' 0.0.0.0.
 */
export function nomiApertiDelCloud(refs, contenitore = CONTENITORE) {
  return nomiDelCloud(refs).filter((nome) => {
    const r = docker(["exec", contenitore, "sh", "-c", `getent hosts ${nome}; getent ahosts ${nome}`]);
    const indirizzi = r.stdout.split(/\r?\n/).filter(Boolean).map((riga) => riga.split(/\s+/)[0]);
    return indirizzi.length === 0 || !indirizzi.every((ip) => INDIRIZZI_CHIUSI.includes(ip));
  });
}

/**
 * 🔴 LE FUNZIONI DI CASA (01/11/2026), solo quelle di FUNZIONI_DI_CASA:
 *  · `operazioni-atomiche`: ogni scrittura a piu' tabelle del gestionale
 *    passa da li' (regola B4 del Contratto): senza, su Casa non si colloca
 *    uno scontrino, non si chiude un conto, non si carica una fattura;
 *  · MEMO (decisione di Alessio del 01/11 sera: Casa deve funzionare come
 *    il gestionale vero, con la STESSA AI): `ascolta-voce`, `leggi-foto`,
 *    `documento-leggi`, `assistente-archivio`. Chiamano Claude (Anthropic)
 *    con la chiave di FILE_CHIAVE_CLAUDE, nello stesso account del
 *    gestionale vero; il tetto di spesa del mese e' quello del database di
 *    Casa. Restano spente posta, Telegram, email ai clienti e il resto.
 *
 * Come restano SOLO quelle, misurato con Supabase CLI 2.122.0:
 *  · il motore delle funzioni monta in sola lettura SOLO la cartella
 *    C:\Casa\supabase\functions, e serve quello che ci trova. Dentro ci
 *    mettiamo solo le cartelle di FUNZIONI_DI_CASA, copiate dal gestionale
 *    a ogni accensione; tutto il resto si toglie. Un nome che non c'e'
 *    risponde «Function not found» (404);
 *  · non pubblica porte sue: ci si arriva solo dalla 44321 di Casa (kong);
 *  · dentro, SUPABASE_URL e' http://kong:8000 (Casa) e la chiave anon e'
 *    quella di Casa: le mette Supabase CLI, non le scriviamo noi;
 *  · come per il database, i nomi del cloud portano a 0.0.0.0 anche li'.
 * ⚠️ Il primo avvio scarica `npm:@supabase/supabase-js@2` da internet; poi
 * resta nel volume supabase_edge_runtime_casa e sopravvive ai riavvii.
 * ⚠️ Dal DATABASE le funzioni restano irraggiungibili: `url_funzioni` punta a
 * 127.0.0.1 dentro il contenitore del database, dove non risponde nessuno.
 * ⚠️ RISCHIO ACCETTATO (revisione ecc:security-reviewer, ripensato il
 * 01/11 sera con MEMO): il motore ha la rete in uscita (npm e Anthropic) e
 * /etc/hosts chiude solo i nomi di nomiDelCloud, non gli indirizzi
 * numerici ne' i nomi del pooler. Nel suo ambiente la CLI mette anche la
 * chiave service_role e l'indirizzo del database di Casa. Le funzioni di
 * Casa usano SOLO SUPABASE_URL, la chiave anon e ANTHROPIC_API_KEY (lo
 * controlla barriere-casa.test.js), e parlano solo con Casa e con
 * Anthropic, a cui mandano quello che Alessio fotografa o detta: come nel
 * gestionale vero. Una funzione che legga altro dall'ambiente non entra.
 */
export const FUNZIONI_DI_CASA = ["operazioni-atomiche", "ascolta-voce", "leggi-foto", "documento-leggi", "assistente-archivio"];

/**
 * La chiave di Claude per Casa: un file `.env` accanto alle funzioni, che
 * Supabase CLI carica nel loro ambiente a ogni `supabase start`. La scrive
 * Alessio con `npm run casa:chiave`; non passa mai dalla chat, non entra
 * nel repository (sta in C:\Casa) e non si stampa: di lei si dice solo se
 * c'e'. ⚠️ Non e' una funzione: preparaLeFunzioni non la tocca.
 */
export const FILE_CHIAVE_CLAUDE = ".env";
const percorsoChiave = () => `${CARTELLA_FUNZIONI}/${FILE_CHIAVE_CLAUDE}`;

/** Il file della chiave, se manca, con la riga vuota da riempire. Restituisce il percorso. */
export function preparaIlFileDellaChiave() {
  mkdirSync(CARTELLA_FUNZIONI, { recursive: true });
  const file = percorsoChiave();
  try {
    const tipo = lstatSync(file);
    if (tipo.isSymbolicLink()) fermati(`FERMO: ${file} e' un collegamento. Toglilo a mano: non lo seguo.`);
    if (!tipo.isFile()) fermati(`FERMO: ${file} non e' un file. Toglilo a mano.`);
  } catch (e) {
    if (e?.code !== "ENOENT") throw e;
    writeFileSync(
      file,
      "# La chiave di Claude per Casa (npm run casa:chiave). Incollala dopo l'uguale, senza spazi.\nANTHROPIC_API_KEY=\n",
      "utf8"
    );
  }
  return file;
}

/**
 * Il testo del file ha UNA chiave di Claude con la forma giusta, e
 * nient'altro che commenti? ⚠️ Nient'altro: una riga come
 * ANTHROPIC_BASE_URL manderebbe la chiave (e le foto) altrove (revisione
 * ecc:security-reviewer).
 */
export function chiaveBenScritta(testo) {
  // Il BOM in testa (Blocco note, PowerShell 5) finirebbe nel nome della variabile.
  if (String(testo ?? "").startsWith("﻿")) return false;
  const righe = String(testo ?? "").split(/\r?\n/).map((r) => r.trim()).filter((r) => r && !r.startsWith("#"));
  return righe.length === 1 && /^ANTHROPIC_API_KEY=sk-ant-[A-Za-z0-9_-]{20,}$/.test(righe[0]);
}

/** C'e' una chiave di Claude ben scritta? Solo vero o falso: la chiave non esce mai. */
export function chiaveDiClaudePresente() {
  try {
    return chiaveBenScritta(readFileSync(percorsoChiave(), "utf8"));
  } catch {
    return false;
  }
}

/** Quando e' cambiato il file della chiave (ms), 0 se non c'e'. */
export function quandoECambiataLaChiave() {
  try {
    return statSync(percorsoChiave()).mtimeMs;
  } catch {
    return 0;
  }
}
export const CONTENITORE_FUNZIONI = "supabase_edge_runtime_casa";
export const CARTELLA_FUNZIONI = `${CARTELLA}/supabase/functions`;
const CONFIGURAZIONE = `${CARTELLA}/supabase/config.toml`;

/** La riga «enabled = ...» della sezione [edge_runtime] di config.toml: indice e valore. */
export function rigaDelRuntime(righe) {
  const inizio = righe.findIndex((r) => r.trim() === "[edge_runtime]");
  for (let i = inizio + 1; inizio >= 0 && i < righe.length && !righe[i].trim().startsWith("["); i++) {
    const m = /^enabled\s*=\s*(true|false)\s*$/.exec(righe[i].trim());
    if (m) return { indice: i, acceso: m[1] === "true" };
  }
  return null;
}

/** Il motore delle funzioni e' acceso in config.toml? */
export const runtimeNellaConfigurazione = () => rigaDelRuntime(readFileSync(CONFIGURAZIONE, "utf8").split("\n"))?.acceso === true;

/** Accende il motore in config.toml. Restituisce true se ha cambiato il file. */
export function accendiIlRuntimeNellaConfigurazione() {
  const righe = readFileSync(CONFIGURAZIONE, "utf8").split("\n");
  const riga = rigaDelRuntime(righe);
  if (!riga) fermati(`In ${CONFIGURAZIONE} non trovo «enabled» nella sezione [edge_runtime].`);
  if (riga.acceso) return false;
  righe[riga.indice] = righe[riga.indice].replace("false", "true");
  writeFileSync(CONFIGURAZIONE, righe.join("\n"), "utf8");
  return true;
}

// 🔴 LA PORTA DELLA SCORCIATOIA (01/11/2026 sera). Sul gestionale vero
// ascolta-voce si installa senza verifica del token (scripts/funzione.mjs,
// SENZA_TOKEN, con il perche'): la Scorciatoia dell'orologio non ha un
// accesso, e la sua barriera e' la chiave voce, controllata dentro prima di
// spendere. Su Casa la stessa decisione la prende config.toml, che la CLI
// legge solo a `supabase start`. Misurato: senza questa sezione il gateway
// locale risponde «Missing authorization header».
// ⚠️ Solo funzioni che sono ANCHE in SENZA_TOKEN del gestionale vero
// (lo controlla tests/unita/barriere-casa.test.js): Casa non apre niente
// che work tiene chiuso.
export const FUNZIONI_SENZA_TOKEN_DI_CASA = ["ascolta-voce"];

/** Il testo di config.toml con «verify_jwt = false» per quelle funzioni. Non tocca il resto. */
export function configurazioneSenzaToken(testo) {
  let righe = testo.split("\n");
  for (const nome of FUNZIONI_SENZA_TOKEN_DI_CASA) {
    const inizio = righe.findIndex((r) => r.trim() === `[functions.${nome}]`);
    if (inizio < 0) {
      righe = [...righe, "", `[functions.${nome}]`, "verify_jwt = false", ""];
      continue;
    }
    let trovata = false;
    for (let i = inizio + 1; i < righe.length && !righe[i].trim().startsWith("["); i++) {
      if (/^verify_jwt\s*=/.test(righe[i].trim())) {
        righe[i] = "verify_jwt = false";
        trovata = true;
      }
    }
    if (!trovata) righe.splice(inizio + 1, 0, "verify_jwt = false");
  }
  return righe.join("\n");
}

/** La porta della Scorciatoia e' aperta in config.toml? */
export const portaDellaScorciatoiaAperta = () => {
  const testo = readFileSync(CONFIGURAZIONE, "utf8");
  return configurazioneSenzaToken(testo) === testo;
};

/** Apre la porta in config.toml. Restituisce true se ha cambiato il file. */
export function apriLaPortaDellaScorciatoia() {
  const testo = readFileSync(CONFIGURAZIONE, "utf8");
  const nuovo = configurazioneSenzaToken(testo);
  if (nuovo === testo) return false;
  writeFileSync(CONFIGURAZIONE, nuovo, "utf8");
  return true;
}

// Le funzioni del gestionale a cui appartiene QUESTO script, non della
// cartella da cui lo si lancia (revisione ecc:code-reviewer).
const FUNZIONI_DEL_GESTIONALE = fileURLToPath(new URL("../supabase/functions", import.meta.url));

const elencoSicuro = (cartella) => {
  try {
    return readdirSync(cartella);
  } catch {
    return [];
  }
};

const uguali = (nome) => JSON.stringify(contenuto(`${CARTELLA_FUNZIONI}/${nome}`)) === JSON.stringify(contenuto(path.join(FUNZIONI_DEL_GESTIONALE, nome)));

/**
 * Mette in C:\Casa\supabase\functions solo FUNZIONI_DI_CASA, copiate dal
 * gestionale, e toglie tutto il resto. Restituisce true se ha cambiato
 * qualcosa: il motore gia' acceso va allora riavviato, perche' potrebbe
 * tenere in memoria il codice vecchio.
 * ⚠️ Si rifiuta di seguire collegamenti (symlink, junction): cancella e
 * scrive solo dentro la cartella vera (revisione ecc:security-reviewer).
 * ⚠️ La copia nuova si prepara a fianco (`.nuova-<nome>`) e prende il posto
 * della vecchia con un cambio di nome: il motore non vede mai mezza cartella.
 */
export function preparaLeFunzioni() {
  mkdirSync(CARTELLA_FUNZIONI, { recursive: true });
  if (lstatSync(CARTELLA_FUNZIONI).isSymbolicLink()) fermati(`FERMO: ${CARTELLA_FUNZIONI} e' un collegamento, non una cartella. Non ho toccato niente.`);
  let cambiato = false;
  for (const voce of elencoSicuro(CARTELLA_FUNZIONI)) {
    const pieno = `${CARTELLA_FUNZIONI}/${voce}`;
    if (lstatSync(pieno).isSymbolicLink()) fermati(`FERMO: ${pieno} e' un collegamento. Toglilo a mano: non lo seguo.`);
    if (voce === FILE_CHIAVE_CLAUDE) continue;
    if (!FUNZIONI_DI_CASA.includes(voce)) {
      rmSync(pieno, { recursive: true, force: true });
      cambiato = true;
    }
  }
  for (const nome of FUNZIONI_DI_CASA) {
    if (uguali(nome)) continue;
    const nuova = `${CARTELLA_FUNZIONI}/.nuova-${nome}`;
    cpSync(path.join(FUNZIONI_DEL_GESTIONALE, nome), nuova, { recursive: true });
    rmSync(`${CARTELLA_FUNZIONI}/${nome}`, { recursive: true, force: true });
    renameSync(nuova, `${CARTELLA_FUNZIONI}/${nome}`);
    cambiato = true;
  }
  return cambiato;
}

/** I file di una cartella con il loro contenuto, per confrontare due copie; {} se non c'e'. */
function contenuto(cartella) {
  let voci;
  try {
    voci = readdirSync(cartella, { recursive: true, withFileTypes: true });
  } catch {
    return {};
  }
  return Object.fromEntries(
    voci
      .filter((v) => v.isFile())
      .map((v) => path.join(v.parentPath, v.name))
      .sort()
      .map((pieno) => [path.relative(cartella, pieno).replaceAll("\\", "/"), readFileSync(pieno, "utf8")])
  );
}

/** Lo stato HTTP della funzione su Casa (OPTIONS, non esegue niente); 0 se non risponde. */
async function statoDellaFunzione(nome, secondi) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORTA_API_CASA}/functions/v1/${nome}`, {
      method: "OPTIONS",
      signal: AbortSignal.timeout(secondi * 1000),
    });
    await r.arrayBuffer();
    return r.status;
  } catch {
    return 0;
  }
}

/**
 * Il controllo delle funzioni di Casa, per la verifica e l'accensione. Non
 * scrive niente. Restituisce i problemi, vuoto se e' accesa solo
 * FUNZIONI_DI_CASA.
 */
export async function problemiDelleFunzioni() {
  const problemi = [];
  if (!runtimeNellaConfigurazione()) problemi.push("il motore delle funzioni e' spento in config.toml: lancia  npm run casa:accendi");
  if (!portaDellaScorciatoiaAperta()) problemi.push("la porta della Scorciatoia (ascolta-voce) e' chiusa in config.toml: lancia  npm run casa:accendi");
  const presenti = elencoSicuro(CARTELLA_FUNZIONI);
  for (const voce of presenti.filter((v) => !FUNZIONI_DI_CASA.includes(v) && v !== FILE_CHIAVE_CLAUDE)) {
    problemi.push(`nella cartella delle funzioni c'e' anche «${voce}»`);
  }
  for (const nome of FUNZIONI_DI_CASA) {
    if (!presenti.includes(nome)) problemi.push(`manca la funzione ${nome}`);
    else if (!uguali(nome)) problemi.push(`${nome} su Casa e' diversa da quella del gestionale: lancia  npm run casa:accendi`);
  }
  // Il database non deve poter chiamare le funzioni (vedi sopra).
  const vault = sql(
    "select coalesce(bool_and(decrypted_secret like 'http://127.0.0.1:%'), false) from vault.decrypted_secrets where name = 'url_funzioni';",
    "Il controllo di url_funzioni"
  );
  if (vault !== "t") problemi.push("url_funzioni nel Vault manca o non punta a 127.0.0.1: il database potrebbe chiamare le funzioni");
  if (docker(["inspect", "-f", "{{.State.Running}}", CONTENITORE_FUNZIONI]).stdout !== "true") {
    problemi.push(`il motore delle funzioni (${CONTENITORE_FUNZIONI}) non e' acceso`);
    return problemi;
  }
  const porte = docker(["inspect", "-f", "{{json .NetworkSettings.Ports}}", CONTENITORE_FUNZIONI]).stdout;
  let pubblicate;
  try {
    pubblicate = Object.values(JSON.parse(porte) || {}).some((p) => Array.isArray(p) && p.length > 0);
  } catch {
    pubblicate = true;
  }
  if (pubblicate) problemi.push(`il motore delle funzioni pubblica porte sue (o non si capisce): ${porte}`);
  for (const nome of nomiApertiDelCloud(CLOUD, CONTENITORE_FUNZIONI)) problemi.push(`raggiungibile dalle funzioni: ${nome}`);
  // ⚠️ Il primo avvio scarica supabase-js: la prima risposta puo' tardare.
  for (const nome of FUNZIONI_DI_CASA) {
    const stato = await statoDellaFunzione(nome, 90);
    if (stato !== 200) problemi.push(`la funzione ${nome} non risponde (${stato || "niente"})`);
  }
  // Le altre del repository devono rispondere «non c'e'» (404).
  for (const nome of readdirSync(FUNZIONI_DEL_GESTIONALE).filter((n) => !n.startsWith("_") && !FUNZIONI_DI_CASA.includes(n))) {
    const stato = await statoDellaFunzione(nome, 30);
    if (stato !== 404) problemi.push(`la funzione ${nome} dovrebbe essere spenta, invece risponde ${stato || "niente"}`);
  }
  return problemi;
}

/**
 * Chi nomina il cloud solo per RICONOSCERLO o per BLOCCARLO, senza
 * chiamarlo: uno per riga, con la ragione. ⚠️ Si aggiunge qui solo dopo
 * aver letto il corpo.
 */
export const RICONOSCITORI = {
  // Confronta url_funzioni con l'indirizzo di Prova per sapere se il database
  // e' Prova (20260919000001). Non si collega a niente; su Casa dice «no».
  "funzione public.siamo_su_prova": "confronta url_funzioni con Prova per riconoscerla, non la chiama",
  // Il blocco di Casa: nomina il cloud per scartarne le chiamate.
  "funzione casa.niente_cloud": "il blocco di Casa, nomina il cloud per scartarlo",
};

/** I posti che nominano il cloud, tolti i riconoscitori dichiarati. */
export function residuiDelCloud(refs) {
  return sql(sqlResiduiDelCloud(refs), "La ricerca degli indirizzi del cloud")
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((posto) => !RICONOSCITORI[posto]);
}

/**
 * Il controllo di Casa costruita, rilanciabile quando si vuole
 * (`npm run casa:verifica`) e chiamato anche alla fine della costruzione e
 * a ogni accensione. Non scrive niente. Restituisce i problemi, vuoto se
 * Casa e' a posto.
 */
export function problemiDiCasa({ esitoRegistro }) {
  const problemi = [];
  const registrate = sql(
    "select coalesce(string_agg(version, ' ' order by version), '') from applied_migrations;",
    "La lettura del registro"
  ).split(/\s+/).filter(Boolean);
  const esito = esitoRegistro(versioniDelleMigrazioni(), registrate);
  if (!esito.completo) {
    problemi.push(`registro incompleto: mancano ${esito.mancanti.join(", ") || "—"}; senza file ${esito.estranee.join(", ") || "—"}`);
  }
  const attivi = sql("select coalesce(string_agg(jobname, ', '), '') from cron.job where active;", "La lettura dei lavori pianificati");
  if (attivi) problemi.push(`lavori pianificati accesi: ${attivi}`);
  for (const posto of residuiDelCloud(CLOUD)) problemi.push(`nomina il cloud: ${posto}`);
  if (!bloccoNelDatabase()) problemi.push("manca il blocco del cloud nel database (casa.niente_cloud)");
  for (const nome of nomiApertiDelCloud(CLOUD)) problemi.push(`raggiungibile dal database: ${nome}`);
  problemi.push(...esposizioneAllaRete());
  const ruoli = sql("select coalesce(string_agg(role::text, ',' order by role), '') from user_roles;", "La lettura dei ruoli");
  if (!ruoli.split(",").includes("titolare")) problemi.push("nessun titolare");
  return { problemi, registrate: registrate.length };
}
