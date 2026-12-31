// =====================================================================
// UNA TABELLA NUOVA NON PUO' NASCERE PIU' LARGA DELLO SCHERMO
// 29/08/2026
// =====================================================================
// 🔴 IL FATTO. La larghezza e' il difetto piu' ripetuto di questo progetto,
// e finora e' stato curato una schermata alla volta. Misurato il 29/08 su
// 60 schermate aperte a 375 punti: **15 costringono a scorrere di lato**,
// e tutte e 15 sono tabelle — da 7 punti fino a 377.
//
// ⚠️ E LA PAGINA NON SCORREVA MAI. In tutte e 15 lo scorrimento era DENTRO
// il riquadro (`overflow-x-auto`), quindi la decisione del 21/08 — «mai
// scorrimento laterale» — SEMBRAVA rispettata. Non lo era: era stata
// spostata di un livello, dove nessuno la misurava. Un controllo che avesse
// guardato solo `document.scrollWidth` avrebbe detto zero su tutte e 15.
//
// ---------------------------------------------------------------------
// PERCHE' UN SETACCIO SUL CODICE E NON UNA MISURA NEL BROWSER
// ---------------------------------------------------------------------
// In questo progetto le prove non hanno un ambiente DOM: nessuna prova
// automatica puo' aprire una schermata e misurarla. Quindi la rete guarda
// la FORMA nel sorgente — che e' anche il momento giusto, perche' avvisa
// mentre si scrive invece che al collaudo.
//
// LA REGOLA: una `<table>` dentro `src/pages/` sta in piedi solo se e'
// nascosta sul telefono (`hidden md:…`), oppure se e' un documento che
// nasce per la CARTA, dove la larghezza dello schermo non c'entra.
// Chi non vuole pensarci usa `<ElencoAdattivo>`, che fa gia' la cosa
// giusta e non compare qui perche' non contiene `<table>` scritta a mano.
//
// ⚠️ LO STATO DI PARTENZA E' CONGELATO, NON PERDONATO. Le nove schermate
// ancora larghe stanno in NOTE_LARGHE con la loro misura: la rete non
// pretende che siano gia' a posto — pretende che **non ne nascano altre**.
// E' la stessa forma di `vincoli_muti_noti` del 25/08: una soglia
// dichiarata invece di un controllo che grida sempre e viene spento.

// =====================================================================
// IL CENSIMENTO RIFATTO — 30/08/2026, e la DEFINIZIONE del metro
// =====================================================================
// 🔴 LA DEFINIZIONE, scritta perche' il metro non possa piu' essere
//    interpretato. **Sbordo di una schermata = quanto contenuto non ci sta,
//    OVUNQUE si trovi.** Si calcola come il massimo fra:
//      (a) quanto la PAGINA eccede la finestra, e
//      (b) per ogni riquadro che sa scorrere di suo, quanto il suo
//          contenuto eccede lo spazio che ha (`scrollWidth - clientWidth`).
//
// ⚠️ **LA DISTINZIONE NON E' «riquadro fatto apposta» CONTRO «riquadro che
//    sborda»**: alla larghezza di un telefono quella distinzione non esiste.
//    E': un riquadro che **non scorre** e' una RETE — sta li' perche' una
//    parola lunghissima non rompa la pagina — e non conta; un riquadro che
//    **scorre** e' un DIFETTO, e conta esattamente quanto scorre. La
//    decisione del 21/08 dice «mai scorrimento laterale» e la cura del
//    25/08 e' «blocchetti sul telefono, tabella sul computer»: non c'e'
//    nessun caso in cui a 375 punti scorrere di lato sia voluto.
//
// ✅ IL METRO E' STATO RIPROVATO su quattro casi di risposta nota prima di
//    fidarsene, e uno doveva farlo fallire:
//      · `/fiscale/andamento`  → **377**, identico al 29/08;
//      · `/ricettario/menu`    → **0**, e deve essere zero;
//      · `/fiscale/deducibilita` → 280 (il 29/08 erano 247) e `/agricolo`
//        → 251 (erano 231): il numero e' cresciuto coi DATI del progetto
//        di prova, non col codice;
//      · e su **tutti e quattro** il metro «ingenuo» — quello che guarda
//        solo `document.scrollWidth` — risponde **zero**. E' il caso che
//        lo fa fallire, ed e' lo stesso errore del 29/08.
//
// 🔴 IL CENSIMENTO DEL 30/08: **71 schermate aperte a 375 punti, 9 larghe**
//    (erano 15 il 29/08). In tutte e nove lo sbordo della PAGINA e' zero.
//      457  /fiscale/previsioni/nuova   ← la piu' larga, e il 29/08 era
//                                          dichiarata «non misurata»
//      377  /fiscale/andamento
//      280  /fiscale/deducibilita
//      251  /agricolo
//      170  /fiscale/deduzioni
//       58  /cassa/previsione
//       58  /cassa/prima-nota
//        8  /editor-menu/bevande
//        7  /personale/mance
//
// ⚠️ **SETTE SONO SPARITE DALL'ELENCO DEL 29/08, E NON TUTTE PERCHE' CURATE.**
//    Il Magazzino lo e' davvero (curato il 29/08 sera). Tracciabilita',
//    Clienti, Fornitori, Scontrinato, Personale e Cassa/Personale misurano
//    zero **anche perche' sul progetto di prova quelle tabelle hanno meno
//    righe di allora**: una tabella corta non sborda. *Uno zero misurato su
//    dati magri non e' una cura.*
//
// 🔴 E IL SETACCIO HA UN PUNTO CIECO, misurato: `/personale/mance` sborda di
//    7 punti e **non contiene nessuna `<table>`** — quindi questa rete non
//    la vede e non la vedra' mai. Il setaccio copre le tabelle scritte a
//    mano; un riquadro largo fatto di altro gli e' invisibile.
// I documenti che nascono per la carta: li' la tabella e' la forma giusta,
// e nasconderla sul telefono farebbe uscire un foglio sbagliato.
export const PER_LA_CARTA = [
  "src/pages/haccp/ManualeCompleto.jsx",
  "src/pages/agenda/StampaAdempimenti.jsx",
  // La conservazione sul foglio della ricetta: esce solo in stampa.
  "src/components/TabellaConservazione.jsx",
];

// 🔴 LE TABELLE ANCORA LARGHE AL 29/08/2026, con lo sbordo misurato a 375
// punti. Ognuna e' un debito dichiarato, non un permesso: la rete diventa
// rossa se ne compare una che non e' in questo elenco, e chi cura una di
// queste la toglie da qui.
export const NOTE_LARGHE = {
  "src/pages/fiscale/AndamentoMensile.jsx": "377 punti — matrice mese × voce, i blocchetti perdono la lettura a colonne",
  "src/pages/fiscale/Deducibilita.jsx": "247 punti — report con totali",
  "src/pages/agricolo/AgricoloHome.jsx": "231 punti — righe con pulsanti e riga che si apre",
  "src/pages/fiscale/DeduzioniFiscali.jsx": "170 punti — report con totali",
  // ✅ MAGAZZINO: TOLTO DA QUI IL 29/08 (sera). Era l'unica tabella che
  // questo elenco dichiarava «il componente adattivo non la copre», e la
  // cura non e' stata rifarla a mano: e' stato **insegnare al componente**
  // le righe che si aprono (`azione` e `aperta` in `ElencoAdattivo`).
  // Misurato dopo, a 375 punti: sbordo **zero**, col modulo dello scarico
  // aperto; sul computer la tabella e' intatta, cinque intestazioni e la
  // riga che si apre a tutta larghezza.
  // ⚠️ E la cura ha prodotto un difetto suo, trovato misurando: un
  // `[&>*]:min-w-0` scavalcava la larghezza minima del campo nota, che
  // invece di andare a capo si schiacciava a **14 punti**.
  // ✅ PRIMA NOTA: TOLTA DA QUI IL 31/08. Curata col telaio, come il
  // Magazzino: la tabella e' diventata `ElencoAdattivo` — blocchetti sul
  // telefono, tabella sul computer, campi dichiarati una volta sola.
  // ⚠️ IL DEBITO ERA SCRITTO 58 PUNTI E MISURATO A 390 NE FACEVA **43**:
  // il numero vecchio veniva da un'altra larghezza. *Un numero scritto in
  // un commento e' una frase destinata a diventare falsa*, e questa e' la
  // prova che il debito andava rimisurato prima di curarlo, non creduto.
  // ⚠️ E lo zero non si legge sulla TASCA, che e' vuota: li' la stessa
  // misura diceva zero sbordi prima della cura. Misurato su Borgo 58, con
  // venti righe dentro — la regola del 30/08, *uno zero misurato su dati
  // magri si legge come una cura*.
  // Dopo, a 390 punti: sbordo **zero**, venti blocchetti; sul computer la
  // tabella e' intatta con le cinque intestazioni.
  // ✅ «CE LA FACCIO?»: TOLTA DA QUI IL 25/10/2026. Sul telefono «Cosa
  // deve uscire» e' un elenco (cosa e quanto in alto, data e da dove
  // sotto), sul computer resta la tabella. Misurato a 390 punti: sbordo
  // della pagina zero, e l'importo si legge intero.
  "src/pages/menu-editor/BevandeVini.jsx": "8 punti — tabella di MODIFICA, i campi si scrivono dentro",
  "src/pages/fiscale/PrevisioneDettaglio.jsx": "non misurata a schermo — matrice",
  "src/pages/fiscale/PrevisioneForm.jsx": "457 punti misurati il 30/08 — modulo a matrice, ed e' la piu' larga di tutte",
  "src/pages/fiscale/Previsioni.jsx": "non misurata a schermo",
  "src/pages/haccp/TemperatureLog.jsx": "non misurata a schermo (registro vuoto sul progetto di prova)",
  "src/pages/calendario/PreventivoDetail.jsx": "non misurata a schermo (serve un preventivo aperto)",
  "src/pages/calendario/ReservationForm.jsx": "non misurata a schermo (dentro un modulo)",
  "src/pages/ricettario/MenuDetail.jsx": "non misurata a schermo (serve un menu aperto)",
  "src/pages/ricettario/StaffRicettaDetail.jsx": "non misurata a schermo (serve una ricetta aperta)",
  "src/pages/personale/DipendenteDetail.jsx": "non misurata a schermo (serve un dipendente aperto)",
  "src/pages/cassa/ScontiOmaggi.jsx": "non misurata a schermo (nessuno sconto sul progetto di prova)",
  "src/pages/ricettario/IngredienteForm.jsx": "gia' curata il 25/08 — la seconda tabella e' dentro `hidden md:block`",
  
  
  
};

// Una tabella e' al sicuro se il pezzo di codice che la contiene la nasconde
// sul telefono. Si guarda la finestra di righe PRIMA della `<table>`, non
// tutto il file: un file puo' avere due tabelle, una curata e una no.
const RIGHE_DI_CONTESTO = 12;

export function tabelleSenzaRiparo(testo) {
  const righe = testo.split(/\r?\n/);
  const fuori = [];
  righe.forEach((riga, i) => {
    if (!/<table[\s>]/.test(riga)) return;
    const da = Math.max(0, i - RIGHE_DI_CONTESTO);
    const contesto = righe.slice(da, i + 1).join("\n");
    // `hidden md:table` sulla tabella stessa, oppure `hidden md:block` sul
    // riquadro che la contiene: sono le due forme in uso nel progetto.
    const riparata = /hidden\s+(md|sm|lg):(table|block|flex|grid)/.test(contesto);
    if (!riparata) fuori.push(i + 1);
  });
  return fuori;
}
