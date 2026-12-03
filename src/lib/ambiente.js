// A quale database è collegato quello che sto guardando.
//
// ⚠️ Serve perché dal 16/08/2026 il gestionale si può puntare al progetto
// di prova (`npm run dev:prova`), e da quel momento esiste un modo nuovo
// di sbagliare che prima non c'era: **scrivere dati finti nel locale
// vero**, o credere finto un dato che è vero. Nessuno dei due si vede
// guardando la schermata — sono identiche.
//
// La regola scelta: **si dichiara sempre**, in tutte e due le direzioni.
// Un avviso che compare solo sul progetto di prova protegge solo chi si
// ricorda che quell'avviso esiste; qui il caso pericoloso — sto sul vero
// e credo di stare sulla prova — ha un segno suo.
//
// Il riferimento del progetto è la parte dell'indirizzo che Supabase dà a
// ogni progetto: sta nell'indirizzo del database, quindi si legge senza
// chiedere niente a nessuno.

/** Il progetto del locale. Gli stessi valori vivono in scripts/comune.mjs. */
export const RIFERIMENTO_PRODUZIONE = "oudjuqbqszisdtwzbxdo";
export const RIFERIMENTO_PROVA = "bnwqgpuyzmzujxfbtyvs";

/**
 * ⚠️ `produzione` e `datiVeri` non sono la stessa domanda (31/10/2026).
 * `produzione` dice «e' il locale» — le barriere e i comandi che toccano il
 * locale guardano questa. `datiVeri` dice «quello che scrivi qui e' vero»:
 * vale per il locale e per Casa, la copia personale di Alessio, e decide
 * solo come si colorano gli avvisi (neutri sui dati veri, terracotta sui
 * finti).
 *
 * Che database è, dato il suo indirizzo. Funzione pura: si prova senza
 * bisogno di un browser e senza bisogno di un database.
 */
export function ambienteDa(url, dichiarato = "") {
  const riferimento = String(url ?? "").match(/https?:\/\/([a-z0-9-]+)\.supabase\./i)?.[1] ?? "";

  if (!riferimento) {
    // 🔴 CASA (31/10/2026): la copia personale di Alessio parla con un
    // Supabase sul suo PC, che non ha un riferimento del cloud. Vale solo se
    // la costruzione lo DICHIARA: un indirizzo qualsiasi senza dichiarazione
    // resta sconosciuto. ⚠️ E la dichiarazione non vince mai su un indirizzo
    // del cloud: «casa» puntata alla produzione resta la produzione.
    if (dichiarato === "casa" && /^https:\/\//i.test(String(url ?? ""))) {
      return { riferimento: "", produzione: false, datiVeri: true, genere: "casa", nome: "Casa, il tuo gestionale personale" };
    }
    return { riferimento: "", produzione: false, datiVeri: false, genere: "sconosciuto", nome: "nessun database" };
  }
  if (riferimento === RIFERIMENTO_PRODUZIONE) {
    return { riferimento, produzione: true, datiVeri: true, genere: "produzione", nome: "il locale vero" };
  }
  if (riferimento === RIFERIMENTO_PROVA) {
    return { riferimento, produzione: false, datiVeri: false, genere: "prova", nome: "il database di prova" };
  }
  // ⚠️ Un terzo database non è «probabilmente la prova»: è un database
  // che nessuno ha dichiarato, e va trattato come tale.
  return { riferimento, produzione: false, datiVeri: false, genere: "sconosciuto", nome: "un database sconosciuto" };
}

/** Quello a cui è collegata QUESTA copia dell'app. */
export function ambienteCorrente() {
  return ambienteDa(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_AMBIENTE);
}

// INTERRUTTORE «sconto e omaggio all'incasso» (3/12/2026, decisione di Alessio): sul locale vero e a Casa resta SPENTO finché
// lo scontrino scontato non è provato sul registratore (gennaio 2027); su Prova è acceso. La migrazione 20261201000001 su work
// non c'è: senza questo interruttore un rilascio per altro porterebbe due pulsanti che danno errore.
// Per accenderlo: togliere la condizione, insieme alla migrazione e allo scontrino scontato.
export function scontoIncassoAcceso(ambiente = ambienteCorrente()) {
  return ambiente.genere === "prova";
}

// =====================================================================
// LE PAGINE CHE VEDONO I CLIENTI
// =====================================================================
// 🔴 TROVATO IL 21/08 aprendo borgo58.it/prenota: in cima al modulo con cui
// un cliente prenota un tavolo campeggiava **«DATI VERI — quello che scrivi
// qui conta davvero»**. Misurato che si vedeva per davvero: visibile, opaco,
// alto 17 punti, a 9 punti dal bordo.
//
// ⚠️ E ERA VOLUTO: il commento in `App.jsx` diceva *«vale anche sulla pagina
// pubblica»*. La ragione era buona — il segnale sta fuori dal Layout perché
// le Comande e il modulo pubblico non lo usano — ma **ha portato con sé un
// destinatario che non c'entra**.
//
// Il segnale serve a chi **scrive nel gestionale**, per sapere se quello che
// scrive è vero. Un cliente che prenota un tavolo non scrive nel gestionale:
// manda una richiesta. Per lui quella frase non vuol dire niente, e nel
// migliore dei casi è rumore tecnico sul sito del ristorante.
//
// ⚠️ L'elenco vive QUI e non dentro il segnale, perché la domanda *«questa
// pagina la vede un cliente?»* tornerà: ogni pagina nuova aperta al pubblico
// dovrà comparire in questo elenco, e il posto per cercarlo è uno solo.
export const PAGINE_DEI_CLIENTI = ["/prenota", "/privacy"];

/**
 * Questa pagina la vede un cliente?
 *
 * ⚠️ La pagina di accesso NON è fra queste, ed è voluto: chi digita il PIN
 * sta per scrivere nel gestionale, ed è il momento in cui sapere su quale
 * database si sta entrando conta di più.
 */
export function paginaDeiClienti(percorso = "") {
  return PAGINE_DEI_CLIENTI.some((p) => percorso === p || percorso.startsWith(p + "/"));
}
