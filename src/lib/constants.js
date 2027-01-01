// Etichette italiane per gli enum del database (schema Ricettario, migrazione 0001).

// 🔴 LE CATEGORIE DEGLI INGREDIENTI NON STANNO PIÙ QUI (27/08/2026).
//
// Erano lo specchio di un enum. Dal 27/08 sono DATI — la tabella
// `categorie_ingrediente` — perché Alessio deve poterne aggiungere una
// MENTRE inserisce un prodotto: era una sua decisione, e la misura che la
// motiva è che 20 prodotti su 133 finivano in «altro».
//
// ⚠️ E NON SONO STATE SOSTITUITE DA UN ELENCO NUOVO, apposta: uno specchio
// di una TABELLA è una seconda verità che il giorno in cui Alessio aggiunge
// una categoria resta indietro — cioè un valore legittimo che non si può
// scegliere, che fra i due modi di sbagliare è quello SILENZIOSO, e quello
// che la rete dei vocabolari esiste per chiudere.
//
// Si leggono con `listCategorieIngrediente()` in `lib/api/ingredients.js`.
// La riga di `SPECCHIATI` in `lib/calcoli/vocabolari.js` è stata tolta per la
// stessa ragione, e una prova impedisce di rimettere l'elenco qui.

// ⚠️ IL GRAMMO C'È DAL 23/08/2026, per i prodotti da pizzico (zafferano,
// cannella, spezie). La ragione è misurata: in kg il fabbisogno di una
// porzione di cannella vale 0,00003708, che nel campo `numeric(12,4)`
// diventa **zero** — ed è il difetto che ha fermato 148 conti su 346.
//
// ⚠️ E NON c'è il milligrammo, per una scelta che non si può correggere
// dopo: un valore di enum non si toglie, e in mg tutti i prezzi si
// vedrebbero «0,00 €» (misurato su nove spezie su nove).
// 🔴 LE UNITÀ DI MISURA NON STANNO PIÙ QUI — 29/08/2026.
//
// Sono diventate DATI (la tabella `unita_misura`) perché i materiali di
// consumo avessero le loro: su un rotolo di carta forno non si offrono kg,
// g e mazzo. Da quel momento un elenco scritto qui è una SECONDA VERITÀ, e
// il primo giorno è già rimasta indietro — il database ne ammetteva nove e
// questo elenco ne offriva cinque, cioè quattro valori legittimi che nessuna
// schermata poteva scegliere.
//
// ⚠️ NON L'HO TROVATO RILEGGENDO: l'ha trovato la rete dei vocabolari,
// diventata rossa da sola. È il caso per cui esiste.
//
// Si leggono con `useUnita()` (`src/lib/unita.js`). Stessa strada delle
// categorie degli ingredienti, uscite di qui il 27/08 per la stessa ragione.

export const STORAGE_TYPES = [
  { value: "frigo_0_4", label: "Frigo 0-4°C" },
  { value: "frigo_4_8", label: "Frigo 4-8°C" },
  { value: "freezer", label: "Freezer" },
  { value: "dispensa", label: "Dispensa" },
  { value: "temperatura_ambiente", label: "Temperatura ambiente" },
];

export const MONTHS = [
  { value: "gen", label: "Gen" },
  { value: "feb", label: "Feb" },
  { value: "mar", label: "Mar" },
  { value: "apr", label: "Apr" },
  { value: "mag", label: "Mag" },
  { value: "giu", label: "Giu" },
  { value: "lug", label: "Lug" },
  { value: "ago", label: "Ago" },
  { value: "set", label: "Set" },
  { value: "ott", label: "Ott" },
  { value: "nov", label: "Nov" },
  { value: "dic", label: "Dic" },
  { value: "tutto_anno", label: "Tutto l'anno" },
];

export const ALLERGENS = [
  { value: "glutine", label: "Glutine" },
  { value: "crostacei", label: "Crostacei" },
  { value: "uova", label: "Uova" },
  { value: "pesce", label: "Pesce" },
  { value: "arachidi", label: "Arachidi" },
  { value: "soia", label: "Soia" },
  { value: "latte", label: "Latte" },
  { value: "frutta_guscio", label: "Frutta a guscio" },
  { value: "sedano", label: "Sedano" },
  { value: "senape", label: "Senape" },
  { value: "sesamo", label: "Sesamo" },
  { value: "anidride_solforosa", label: "Anidride solforosa" },
  { value: "lupini", label: "Lupini" },
  { value: "molluschi", label: "Molluschi" },
];

export const SUPPLIER_CATEGORIES = [
  { value: "ortofrutta", label: "Ortofrutta" },
  { value: "carne", label: "Carne" },
  { value: "pesce", label: "Pesce" },
  { value: "latticini", label: "Latticini" },
  { value: "secco", label: "Secco" },
  { value: "bevande", label: "Bevande" },
  { value: "economato", label: "Economato" },
  { value: "altro", label: "Altro" },
];

// 🔴 I LUOGHI DEI PROMEMORIA — 28/10/2026, chiesto da Alessio: «ricordami di
//    fare questo quando arrivo a casa».
// ⚠️ LA FUNZIONE «QUANDO ARRIVO» È STATA TOLTA il 12/11/2026 (decisione di
//    Alessio: raggio troppo largo dei Comandi dell'iPhone, GPS che oscilla,
//    notifiche ripetute). Nessuna schermata la usa più, e l'elenco resta
//    lo stesso per una ragione sola: è lo specchio del vincolo
//    `luogo_chiuso` (20261028000006), che resta, perché gli impegni che
//    hanno già un luogo lo tengono — nessun dato perso. La rete dei
//    vocabolari (`vocabolari.js`) controlla che i due dicano la stessa cosa.
export const TASK_LUOGHI = [
  { value: "casa", label: "Casa" },
  // ⚠️ Era «ristorante» fino al 28/10/2026: Alessio l'ha chiamata cantina.
  { value: "cantina", label: "Cantina" },
];

// LE LINEE DELLA PREVISIONE (24/08/2026, disegno chiuso da Alessio in
// docs/mandati/20260824_le_linee_della_previsione.md).
//
// ⚠️ LA SALA NON È QUI, ed è voluto: vive nelle colonne dello scenario —
// scontrino, coperti dei mesi — perché è la linea attorno a cui tutto il
// resto è costruito. Queste cinque sono quelle che si aggiungono.
export const LINEE_PREVISIONE = [
  { value: "lunch", label: "Lunch" },
  { value: "chef_table", label: "Chef table" },
  { value: "lounge", label: "Lounge apericena" },
  { value: "eventi", label: "Eventi" },
  { value: "barattoli", label: "Barattoli trasformati" },
];

// COME SI CONTA UNA LINEA.
//
// 🔴 Alessio, sui barattoli: *«non è un coperto: non forzarlo in quella
// forma»*. La distinzione non è un dettaglio di calcolo — è il modo in cui
// quella linea si vende, e serve al pareggio (che in coperti conta solo
// ciò che è a coperto) e domani al confronto col reale.
export const FORME_LINEA = [
  { value: "a_coperto", label: "a coperto (coperti × scontrino)" },
  { value: "a_forfait", label: "a forfait (quanti × incasso medio)" },
  { value: "a_pezzo", label: "a pezzo (quanti pezzi × prezzo)" },
];

// La forma con cui una linea si conta di solito: si PROPONE scegliendo la
// linea, e resta correggibile. ⚠️ Un evento a coperto o un lunch a forfait
// sono possibili — è il suo locale, non una regola nostra.
export const FORMA_TIPICA = {
  lunch: "a_coperto",
  chef_table: "a_coperto",
  lounge: "a_coperto",
  eventi: "a_forfait",
  barattoli: "a_pezzo",
};

export const RECIPE_CATEGORIES = [
  { value: "antipasto", label: "Antipasto" },
  { value: "primo", label: "Primo" },
  { value: "secondo", label: "Secondo" },
  { value: "dolce", label: "Dolce" },
  // 26/12/2026: vive nel Ricettario; non ha una sezione nel menu.
  { value: "pani_derivati", label: "Pani e derivati" },
  // 🔴 IL FINGER FOOD È UNA CATEGORIA, non più un'etichetta accanto al
  // nome (24/08/2026, decisione di Alessio). ⚠️ La differenza non è di
  // forma: un piatto di questa categoria ha un **formato diverso** — al
  // posto di ingredienti e preparazioni ha una lista di finger, il costo
  // è la somma dei finger che contiene, e gli allergeni si sommano da
  // quelli. Un'etichetta non poteva reggere niente di tutto questo.
  { value: "finger_food", label: "Finger food" },
];

// È un piatto composto di finger? — la domanda in un posto solo.
// ⚠️ Si guarda la CATEGORIA e non «contiene finger»: un piatto di finger
// food appena creato non ne contiene ancora nessuno, e deve comunque
// aprirsi col formato giusto. Dedurlo dal contenuto vorrebbe dire che il
// formato cambia sotto le mani mentre lo si compone.
export const eFingerFood = (category) => category === "finger_food";

export const RECIPE_TYPES = [
  { value: "piatto_finito", label: "Piatto finito" },
  { value: "preparazione", label: "Preparazione (semilavorato)" },
  // 🔴 IL FINGER (19/08/2026, blocco 1 del mandato dei finger food). È un
  // pezzo finito che entra in un piatto di finger food — non una
  // preparazione, e la differenza non è di parole: una preparazione si
  // PRODUCE a dosi, e finisce in Produzioni e sotto la sorveglianza delle
  // rese. Un finger no: si compone e basta.
  //
  // ⚠️ SI CHIAMAVA «BOCCONCINO» fino al 24/08, e la parola è stata tolta
  // ovunque su richiesta di Alessio: due nomi per la stessa cosa fanno
  // cercare due cose. Il valore nel database era già `finger`.
  //
  // ⚠️ E come una preparazione, un finger DEVE avere una resa (1 pezzo): il
  // calcolo del costo e dello scarico divide per la resa del componente, e
  // senza resa il risultato è NULL — cioè costo e merce che spariscono
  // senza nessun errore. Il vincolo è nel database (`componente_richiede_resa`).
  { value: "finger", label: "Finger (un pezzo di un piatto di finger food)" },
];

// PUÒ STARE DENTRO UN'ALTRA RICETTA? — la domanda in un posto solo.
//
// Preparazioni e finger sì, piatti finiti no: è la regola che il database
// impone in `check_recipe_component`, e qui serve alle schermate per sapere
// quando chiedere la RESA — che per un componente è obbligatoria (senza, il
// calcolo del costo e dello scarico dà NULL e sparisce in silenzio).
//
// ⚠️ Si scrive «non è un piatto finito» e non «è preparazione o finger»
// apposta: un tipo nuovo domani sarebbe trattato da componente, che è il
// verso prudente — gli si chiederebbe la resa invece di lasciarlo passare
// senza. Il permesso vero lo dà comunque il database.
export const eComponente = (recipeType) => recipeType !== "piatto_finito";

// I QUATTRO STATI DI UNA RICETTA (24/08/2026, riscritti su richiesta di
// Alessio: *«una striscia sola con quattro stati»*).
//
// ⚠️ NON SONO UNA COLONNA, e non devono diventarlo: «in sviluppo» e
// «pronta» sono `pronta_per_carta`, «in carta» è un **RIFLESSO** che dice
// se la ricetta sta in un menu attivo (16/08), «ritirata» è una data.
// Fondere le tre cose in un enum sarebbe più bello a vedersi e
// distruggerebbe il riflesso, cioè l'unica ragione per cui «in carta» non
// può mentire. L'etichetta si deriva, non si salva.
//
// ⚠️ L'ORDINE È QUELLO DEL PERCORSO DI UN PIATTO, e la striscia lo mostra:
// in sviluppo → pronta → in carta → ritirata. Le prime tre si attraversano
// in avanti, l'ultima è un'uscita di lato.
export const RECIPE_STATI = [
  { value: "in_sviluppo", label: "In sviluppo", colorClass: "bg-b58-inverso-soft" },
  { value: "pronta", label: "Pronta per la carta", colorClass: "bg-b58-gold" },
  { value: "in_carta", label: "In carta", colorClass: "bg-b58-olive" },
  { value: "ritirata", label: "Ritirata", colorClass: "bg-b58-inverso-soft/60" },
];

// ⚠️ «Ritirata» VINCE su tutto il resto, e non è una scelta di comodo: il
// database impedisce che una ricetta ritirata sia anche in carta (le due
// porte chiuse dalla 20260824000025), quindi qui i due casi non si possono
// presentare insieme. Se un giorno si presentassero, sarebbe un difetto —
// e mostrare «ritirata» è il verso prudente: fa cercare il problema.
export const statoRicetta = (prontaPerCarta, inCarta, ritirataIl) => {
  if (ritirataIl) return "ritirata";
  if (inCarta) return "in_carta";
  if (prontaPerCarta) return "pronta";
  return "in_sviluppo";
};

export const recipeStatusLabel = (prontaPerCarta, inCarta, ritirataIl) => {
  const stato = statoRicetta(prontaPerCarta, inCarta, ritirataIl);
  return RECIPE_STATI.find((s) => s.value === stato);
};

// 🔴 UNA PREPARAZIONE NON È UN PIATTO — 12/09/2026, dal collaudo
// sull'iPhone. Una preparazione mostrava «Pronta per la carta» e «In
// carta», ma in un menu non può entrare: il database la rifiuta dal 20/08
// (`20260820000002_in_menu_solo_i_piatti`). Un gesto offerto su una cosa
// che non può succedere è una promessa falsa.
//
// ⚠️ SOLO LA PREPARAZIONE, decisione di Alessio del 12/09/2026: finger e
//    selezioni di finger si vendono e possono stare in carta, quindi tengono
//    i quattro stati e le regole del piatto. La prima stesura della notte li
//    aveva messi insieme alla preparazione, ed era sbagliato.
//
// ⚠️ STESSE COLONNE, PAROLE DIVERSE, e nessuna riscrittura: «pronta per
//    l'uso» è `pronta_per_carta` vero, come per un piatto. Non si crea una
//    colonna nuova e non si trasforma niente: una preparazione già segnata
//    pronta si legge «Pronta per l'uso» il giorno dopo, senza che nessuno
//    tocchi il database. «In carta» non c'è, perché è il riflesso di un
//    menu (16/08) e una preparazione in un menu non ci sta.
export const STATI_PREPARAZIONE = [
  { value: "in_sviluppo", label: "In sviluppo", colorClass: "bg-b58-inverso-soft" },
  { value: "pronta", label: "Pronta per l'uso", colorClass: "bg-b58-gold" },
  { value: "ritirata", label: "Ritirata", colorClass: "bg-b58-inverso-soft/60" },
];

// Un tipo che non si conosce (una riga letta senza il tipo: uno storico,
// una risposta di MEMO) si legge come un piatto, cioè come prima.
const ePreparazioneTipo = (recipeType) => recipeType === "preparazione";

export const statiPerTipo = (recipeType) =>
  ePreparazioneTipo(recipeType) ? STATI_PREPARAZIONE : RECIPE_STATI;

// ⚠️ UNA PREPARAZIONE CON `in_carta` VERO si legge «pronta», mai «in
//    carta»: può esserci soltanto una riga di prima del 20/08, e `in_carta`
//    richiede `pronta_per_carta` (vincolo del database) — quindi era stata
//    segnata pronta. La scheda lo dice a parte, e non riscrive niente.
export const statoPerTipo = (recipeType, prontaPerCarta, inCarta, ritirataIl) => {
  if (!ePreparazioneTipo(recipeType)) return statoRicetta(prontaPerCarta, inCarta, ritirataIl);
  if (ritirataIl) return "ritirata";
  if (prontaPerCarta || inCarta) return "pronta";
  return "in_sviluppo";
};

export const etichettaStato = (recipeType, prontaPerCarta, inCarta, ritirataIl) => {
  const stato = statoPerTipo(recipeType, prontaPerCarta, inCarta, ritirataIl);
  return statiPerTipo(recipeType).find((s) => s.value === stato);
};

export const VIDEO_PLATFORMS = [
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "altro", label: "Altro" },
];

export const SEASONS = [
  { value: "primavera", label: "Primavera" },
  { value: "estate", label: "Estate" },
  { value: "autunno", label: "Autunno" },
  { value: "inverno", label: "Inverno" },
  { value: "tutto_anno", label: "Tutto l'anno" },
];

export const STEP_PHASES = [
  { value: "mise_en_place", label: "Mise en place" },
  { value: "cottura", label: "Cottura" },
  { value: "finitura", label: "Finitura" },
  { value: "impiattamento", label: "Impiattamento" },
];

export const COOKING_TECHNIQUES = [
  { value: "tradizionale", label: "Tradizionale" },
  { value: "sottovuoto", label: "Sottovuoto" },
  { value: "CBT", label: "CBT" },
  { value: "abbattitore", label: "Abbattitore" },
  { value: "bagnomaria", label: "Bagnomaria" },
  { value: "frittura", label: "Frittura" },
  { value: "griglia", label: "Griglia" },
  { value: "forno", label: "Forno" },
  { value: "crudo", label: "Crudo" },
  { value: "altro", label: "Altro" },
];

// ⚠️ Vocabolario CHIUSO, e in tre posti che devono restare d'accordo: qui,
// dentro `record_stock_consumption` e nel vincolo della tabella
// `stock_consumptions`. Testo libero produrrebbe «vitto», «Vitto
// personale» e «pasto staff», cioè tre totali che non si sommano.
export const CONSUMPTION_REASONS = [
  { value: "consumo", label: "Consumo" },
  { value: "spreco", label: "Spreco" },
  // Il cibo che mangia la brigata è food cost che non genera ricavo: se
  // non lo si distingue, gonfia il food cost dei piatti venduti e fa
  // cercare un problema in cucina che non esiste (16/08/2026).
  { value: "vitto_personale", label: "Vitto del personale" },
  { value: "rettifica", label: "Rettifica (correzione da conteggio fisico)" },
  // La merce torna da chi l'ha venduta (23/08/2026, blocco 3 del mandato).
  // ⚠️ Esce dal magazzino come uno spreco e NON è uno spreco: contarla lì
  // farebbe cercare un problema in cucina che non esiste.
  { value: "reso_fornitore", label: "Reso al fornitore" },
];

// Dove sono finite le mance: quelle in contanti restano nel cassetto,
// quelle su carta arrivano in banca insieme agli incassi.
export const TIP_MEZZI = [
  { value: "contanti", label: "Contanti" },
  { value: "carta", label: "Carta" },
];

// Come si paga una FATTURA FORNITORE.
//
// ⚠️ L'assegno c'è dal 17/08/2026: mancava, e Alessio conta di usarne una
// trentina prima dell'apertura. Un pagamento vero che il gestionale non sa
// nominare finisce registrato come qualcos'altro.
// ⚠️ Il vocabolario è chiuso in TRE posti che devono restare d'accordo: qui,
// nella funzione `pay_supplier_invoice` e nel vincolo su
// `supplier_invoices`. Da oggi c'è una rete che lo controlla —
// `src/lib/calcoli/vocabolari.js` e `tests/app/vocabolari.test.js`.
export const PAYMENT_METHODS = [
  { value: "contante", label: "Contante" },
  { value: "bonifico", label: "Bonifico" },
  { value: "assegno", label: "Assegno" },
  { value: "carta", label: "Carta" },
];

// 🔴 `PAYMENT_METHODS_SPESA` NON ESISTE PIÙ — 19/08/2026, decisione di
// Alessio. Era nato il 17/08 perché la lista della spesa e le fatture
// avevano due vocabolari diversi: la lista rifiutava l'assegno, e il menu
// lo offriva lo stesso. ⚠️ Ma la separazione poggiava su una ragione che
// è caduta: quella schermata **non sapeva cosa farsene del mezzo** — lo
// registrava e non ne conseguiva niente. Da quando «l'ho comprato e
// pagato» scrive un'uscita vera in prima nota, il mezzo *serve*, e i due
// elenchi sono tornati uno solo: `PAYMENT_METHODS`, assegno compreso.
//
// ⚠️ Se qualcuno li riseparasse, la rete del 17/08 se ne accorge: il
// vincolo sul database e questo elenco vengono confrontati da
// `tests/app/vocabolari.test.js`.

// Con che soldi ha pagato Alessio quando paga lui per conto della società
// («Ho pagato io»): i SUOI, mai quelli di Borgo 58.
// ⚠️ Un elenco solo dal 13/11/2026: lo scelgono «Ho pagato io» in
// /cassa/personale e «Come paghi → Ho pagato io» in Fatture fornitori, e le
// due schermate non devono poter dire due cose diverse. Specchio del vincolo
// su `anticipazioni_socio.fondi` (rete dei vocabolari).
export const FONDI_ANTICIPO = [
  { value: "contanti", label: "contanti miei" },
  { value: "conto_personale", label: "il mio conto" },
];

// Com'è finita una riga della lista della spesa. ⚠️ «Non presa» non c'è, e
// non è una dimenticanza: quella riga viene cancellata, quindi non lascia
// un esito da conservare.
export const ESITI_RIGA_LISTA = [
  { value: "comprata", label: "Comprata e pagata" },
  { value: "gratis", label: "Avuta gratis" },
  { value: "arrivata_con_documento", label: "Arrivata con un documento" },
];
export const CLEANING_FREQUENCIES = [
  { value: "giornaliera", label: "Giornaliera" },
  { value: "settimanale", label: "Settimanale" },
  { value: "mensile", label: "Mensile" },
  { value: "altro", label: "Altro" },
];

export const PEST_CONTROL_TYPES = [
  { value: "ispezione", label: "Ispezione" },
  { value: "trattamento", label: "Trattamento" },
];

export const NC_CATEGORIES = [
  { value: "temperatura", label: "Temperatura" },
  { value: "ricevimento", label: "Ricevimento merci" },
  { value: "pulizia", label: "Pulizia e sanificazione" },
  { value: "disinfestazione", label: "Disinfestazione" },
  // Nasce dallo scadenziario (13/08/2026): buttare una partita scaduta
  // scrive da sé la riga qui. In "Altro" non la ritroverebbe nessuno.
  { value: "scadenza", label: "Prodotto scaduto o eliminato" },
  { value: "altro", label: "Altro" },
];

export const CASH_DIRECTIONS = [
  { value: "entrata", label: "Entrata" },
  { value: "uscita", label: "Uscita" },
];

// ogni tipo diverso da «non documentato» vale come documento nei calcoli
// fiscali (§3.4, §3.17)
export const CASH_DOCUMENT_TYPES = [
  { value: "fattura", label: "Fattura" },
  { value: "scontrino", label: "Scontrino" },
  { value: "autofattura", label: "Autofattura" },
  { value: "documento_raccoglitore_occasionale", label: "Documento raccoglitore occasionale" },
  // Affitto a un privato senza partita IVA: il documento è il contratto
  // registrato, la ricevuta è facoltativa. Deciso da Alessio il 01/01/2027.
  { value: "contratto_di_affitto", label: "Contratto di affitto" },
  // Bene usato comprato da un privato: ricevuta di vendita firmata.
  { value: "ricevuta_da_privato", label: "Ricevuta da privato" },
  // Le spese della banca (commissioni, canone): il documento è l'estratto
  // conto. Deciso da Alessio il 25/10/2026.
  { value: "estratto_conto", label: "Estratto conto" },
  { value: "non_documentato", label: "Non documentato" },
];

export const DISCOUNT_GIFT_TYPES = [
  { value: "sconto", label: "Sconto" },
  { value: "omaggio", label: "Omaggio" },
];

export const ORDER_DESTINATIONS = [
  { value: "cucina", label: "Cucina" },
  { value: "bar", label: "Bar" },
];

export const ORDER_PAYMENT_METHODS = [
  { value: "contante", label: "Contante" },
  { value: "carta", label: "Carta" },
];

// Soglia fattura semplificata (§3.4/§6): scontrino ≤400€ → promemoria IVA.
export const SIMPLIFIED_INVOICE_THRESHOLD = 400;

// Le regole di deducibilità NON stanno più qui (15/08/2026).
// Vivevano in questo file come DEDUCTION_CATEGORIES, con sopra scritto
// «unica fonte di verità», e il calcolo stava in src/lib/deducibility.js.
// Erano due cose sbagliate insieme: percentuali fiscali dentro il bundle
// pubblico — e sono proprio quelle che il quesito L4 aspetta da Laura,
// quindi cambiarle voleva dire fare un deploy invece di riempire un campo —
// e un secondo calcolo accanto a quello che il mandato «personale e
// tesoreria» chiedeva di costruire, cioè due risposte alla stessa domanda.
// Ora: tabella regole_deducibilita e funzione quota_deducibile() nel
// database, governate da Alessio da «Proiezione fiscale → Deducibilità dei
// costi». Il client le legge da src/lib/api/deducibilita.js e non ricalcola.

export const FISCAL_PAYMENT_METHODS = [
  { value: "bonifico", label: "Bonifico", tracciato: true },
  { value: "carta", label: "Carta", tracciato: true },
  { value: "app", label: "App di pagamento", tracciato: true },
  { value: "altro_tracciato", label: "Altro tracciato", tracciato: true },
  { value: "contante", label: "Contante", tracciato: false },
];

export const FISCAL_TOOL_CATEGORIES = [
  { value: "deduzione", label: "Deduzione" },
  { value: "credito_imposta", label: "Credito d'imposta" },
  { value: "bando", label: "Bando" },
  { value: "incentivo", label: "Incentivo" },
];

export const FISCAL_TOOL_STATUSES = [
  { value: "attivo", label: "Attivo" },
  { value: "da_verificare", label: "Da verificare" },
  { value: "scaduto", label: "Scaduto" },
  { value: "abolito", label: "Abolito" },
];

export const EMPLOYEE_STATUSES = [
  { value: "attivo", label: "Attivo" },
  { value: "cessato", label: "Cessato" },
];

export const CONTRACT_TYPES = [
  { value: "indeterminato", label: "Indeterminato" },
  { value: "determinato", label: "Determinato" },
  { value: "apprendistato", label: "Apprendistato" },
  { value: "stagionale", label: "Stagionale" },
  { value: "extra", label: "Extra / a chiamata" },
  { value: "altro", label: "Altro" },
];

export const LEAVE_TYPES = [
  { value: "ferie", label: "Ferie" },
  { value: "permesso", label: "Permesso" },
  { value: "malattia", label: "Malattia" },
  { value: "altro", label: "Altro" },
];

export const COMPLIANCE_DOC_TYPES = [
  { value: "contratto", label: "Contratto" },
  { value: "idoneita_sanitaria", label: "Idoneità sanitaria" },
  { value: "formazione_haccp", label: "Formazione HACCP" },
  { value: "formazione_sicurezza", label: "Formazione sicurezza" },
  { value: "documento_identita", label: "Documento d'identità" },
  { value: "permesso_soggiorno", label: "Permesso di soggiorno" },
  { value: "altro", label: "Altro" },
];

// Regime fiscale mance (§6): imposta sostitutiva 5%, si applica se il reddito
// da lavoro dipendente dell'anno precedente ≤75.000€; le mance agevolate sono
// nel limite del 30% del reddito annuo.
export const MANCE_REGIME_INCOME_THRESHOLD = 75000;
export const MANCE_CAP_RATE = 0.3;
export const MANCE_SUBSTITUTE_TAX_RATE = 0.05;

export const CROP_STATUSES = [
  { value: "pianificato", label: "Pianificato" },
  { value: "seminato", label: "Seminato" },
  { value: "in_crescita", label: "In crescita" },
  { value: "raccolto", label: "Raccolto" },
  { value: "chiuso", label: "Chiuso" },
];

export const RESERVATION_TYPES = [
  { value: "prenotazione", label: "Prenotazione" },
  { value: "evento", label: "Evento" },
];

// Elenco CHIUSO: prima erano testo libero e su venti righe convivevano
// quattro convenzioni diverse ("Adempimenti societari", "Documenti",
// "amministrativo", vuoto). Il database normalizza e rifiuta il resto —
// qui vivono solo le etichette da mostrare.
export const TASK_CATEGORIES = [
  { value: "fisco_scadenze", label: "Fisco e scadenze" },
  { value: "documenti", label: "Documenti" },
  { value: "fornitori_pagamenti", label: "Fornitori e pagamenti" },
  { value: "personale", label: "Personale" },
  { value: "haccp_locale", label: "HACCP e locale" },
  // 15/10/2026, chiesto da Alessio: i lavori al locale hanno una sezione
  // loro in Agenda (`sezioneDi` in `calcoli/agenda.js`).
  { value: "lavori", label: "Lavori da fare" },
  { value: "altro", label: "Altro" },
];

// 🔴 LE QUATTRO CADENZE FISSE SONO SPARITE — 10/09/2026, deciso da Alessio.
//
// Erano «ogni mese / tre mesi / sei mesi / anno», cioè il calendario
// fiscale: e infatti gli unici impegni ricorrenti mai nati sono
// adempimenti societari. Cambiare i filtri della cappa ogni sei settimane
// non stava in quell'elenco, e chi ci provava non trovava nessuna casella
// — senza nessun errore, quindi sembrava che la cosa non si potesse fare
// invece che non fosse prevista.
//
// Al loro posto due dati: quante volte (`ricorrenza_ogni`, un numero) e di
// che cosa — questo elenco. Le quattro di prima sono casi particolari
// della forma nuova (ogni 1 mesi, ogni 3 mesi, ogni 6 mesi, ogni 1 anni),
// quindi non si è perso niente.
//
// ⚠️ Elenco CHIUSO come tutti gli altri: il database rifiuta le altre
// parole, perché sono le sole quattro che qualcuno sa contare.
// 🔴 IL SOLLECITO HA DUE UNITA' IN PIU' DELLA RICORRENZA — 20/09/2026.
//    Un impegno che si ripete ogni dieci minuti non esiste; un sollecito
//    sì: «ricordamelo fra un'ora se non l'ho fatto». Le quattro di sempre
//    restano le stesse parole, così i due elenchi non divergono — chi ne
//    aggiunge una alla ricorrenza la trova anche qui.
// ⚠️ Sotto i cinque minuti il database rifiuta: un avviso ogni minuto non è
//    un promemoria, è un martello.
export const TASK_SOLLECITO_UNITA = [
  { value: "minuti", label: "minuti" },
  { value: "ore", label: "ore" },
  { value: "giorni", label: "giorni" },
  { value: "settimane", label: "settimane" },
  { value: "mesi", label: "mesi" },
  { value: "anni", label: "anni" },
];

export const TASK_RICORRENZA_UNITA = [
  { value: "giorni", label: "giorni" },
  { value: "settimane", label: "settimane" },
  { value: "mesi", label: "mesi" },
  { value: "anni", label: "anni" },
];

// ⚠️ Non si usa più in Agenda: l'urgenza la dice la scadenza, non un
// campo dichiarato a mano (su venti righe valeva "alta" per tutti gli
// adempimenti e "media" per tutto il resto — non distingueva niente).
// Resta perché la colonna è `not null` e alcuni moduli la scrivono ancora.
export const TASK_PRIORITIES = [
  { value: "alta", label: "Alta" },
  { value: "media", label: "Media" },
  { value: "bassa", label: "Bassa" },
];

export const TASK_STATUSES = [
  { value: "da_fare", label: "Da fare" },
  { value: "in_corso", label: "In corso" },
  { value: "completato", label: "Completato" },
];

export const RESERVATION_STATUSES = [
  { value: "richiesta_in_attesa", label: "Richiesta in attesa" },
  { value: "confermata", label: "Confermata" },
  // 🔴 «SERVITA» È NATA IL 21/08 da un difetto trovato da Alessio: chiudendo
  // il conto, il tavolo tornava «prenotato» invece di liberarsi. Mancava lo
  // stato che dice *è venuto, ha mangiato, se n'è andato*.
  // ⚠️ Non la scrive nessuno a mano: la scrive il database quando un conto
  // si chiude (`trg_conto_chiuso_servita`). È qui perché i filtri e gli
  // elenchi possano nominarla, non perché si scelga.
  { value: "servita", label: "Servita" },
  // 🔴 «NON PRESENTATA» È NATA IL 22/08, dal difetto trovato costruendo i
  // due mesi finti: chi non veniva restava «confermata» per sempre, e non
  // si distingueva da un conto che qualcuno si era dimenticato di
  // chiudere. Due fatti opposti con la stessa faccia.
  // ⚠️ Questa invece SI SCEGLIE a mano — è l'unico modo di saperlo: nessun
  // gesto del gestionale dice «non è venuto», perché non è successo
  // niente. È il contrario di «servita», che la scrive il database.
  { value: "non_presentata", label: "Non si è presentato" },
  { value: "rifiutata", label: "Rifiutata" },
  { value: "annullata", label: "Annullata" },
];

// Soglie food cost (§5.3 del doc): >25% rosso, >22% giallo, altrimenti verde.
export const foodCostLevel = (pct) => {
  if (pct == null) return "neutral";
  if (pct > 25) return "danger";
  if (pct > 22) return "warning";
  return "ok";
};

export const labelFor = (list, value) =>
  list.find((item) => item.value === value)?.label ?? value;

// 🔴 `useGrouping: "always"` — TROVATO IL 22/08 GUARDANDO I PRESTITI, e
// non è una preferenza tipografica: l'italiano di `Intl` **non raggruppa
// sotto le cinque cifre**, quindi 4.500 usciva «4500,00 €» a schermo mentre
// la funzione `euro()` del database, nello stesso gestionale e a volte
// nella stessa schermata, scriveva «4.500,00 €».
//
// ⚠️ È la famiglia chiusa il 17/08 col database — *un importo si scrive in
// un modo solo* — vista dal lato che era rimasto fuori. E si notava poco
// perché quasi tutti gli importi di prova sono sotto i 1.000 o sopra i
// 10.000: **i numeri a quattro cifre sono la fascia in cui i due mondi
// divergono**, e sono quelli dei prestiti, degli stipendi e delle fatture
// grosse.
//
// 🔴 E UN IMPORTO PICCOLISSIMO NON SI SCRIVE «0,00 €» (30/08/2026). Nasce da
// una cosa vista da Alessio: nelle Produzioni «Busiate trafilate» diceva
// **costata 0,00 €**, e misurando il costo vero era **0,0034 €**. Non era un
// dato mancante: era un dato vero scritto in un modo che si legge «gratis».
// ⚠️ È la famiglia che questo progetto insegue — un numero *plausibile* al
// posto di uno vero — e qui la cura sta in un posto solo, non nella
// schermata dove è stato visto.
// ⚠️ Vale nei due versi: anche −0,004 € non è zero.
// ⚠️ E NON tocca il caso «vuoto»: un importo che non c'è continua a
// scriversi 0,00 € come prima. È un difetto suo, di un'altra famiglia, e
// cambiarlo qui toccherebbe ogni schermata del gestionale in una notte in
// cui nessuno può guardarle tutte.
const SOTTO_UN_CENTESIMO = 0.005;
export const formatEUR = (value) => {
  const n = Number(value ?? 0);
  const scritto = new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    useGrouping: "always",
  }).format(n === 0 ? 0 : n); // mai «−0,00 €»
  if (n !== 0 && Math.abs(n) < SOTTO_UN_CENTESIMO) {
    return n > 0 ? "meno di 0,01 €" : "meno di −0,01 €";
  }
  return scritto;
};

// UNA PERCENTUALE COME LA SCRIVE UNA PERSONA (24/08/2026).
//
// 🔴 Nasce da un difetto VISTO a schermo, non dedotto: la scheda di un
// finger diceva «il food cost è il 26.6%» — col punto inglese, in mezzo a
// una frase in italiano dove tutti gli altri numeri hanno la virgola. È la
// stessa famiglia dei «5.8785 kg» del 17/08.
//
// ⚠️ Il numero arriva già arrotondato dal database: qui si SCRIVE, non si
// arrotonda una seconda volta. Due arrotondamenti in fila su uno stesso
// numero sono il modo in cui due schermate cominciano a dire due cifre
// diverse.
export const formatPercento = (value, decimali = 1) =>
  value == null
    ? "—"
    : `${new Intl.NumberFormat("it-IT", {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimali,
      }).format(value)}%`;

// Una quantità come la scrive una persona.
//
// ⚠️ Nasce da una piccolezza del collaudo (17/08): in Magazzino si leggeva
// «5.8785 kg» — il residuo di uno scarico calcolato, col punto inglese e
// quattro decimali che nessuno userà mai per prendere una decisione.
// Al massimo due decimali, e gli zeri in coda si tolgono: «10 kg» si legge
// meglio di «10,00 kg», e «5,88 kg» dice tutto quello che serve.
// 🔴 UNA QUANTITÀ PICCOLISSIMA NON SI SCRIVE «0» (30/08/2026), ed è la
// stessa famiglia dell'importo curato poche ore prima. `maximumFractionDigits: 2`
// faceva diventare **0,0002 kg** un secco **«0»** — e per questo dieci punti
// del gestionale scavalcavano questa funzione e stampavano il numero grezzo,
// col punto inglese in mezzo a una frase italiana.
// ⚠️ La cura non è alzare i decimali per tutti: è che un numero **diverso da
// zero non possa mai scriversi zero**. Sopra lo 0,01 restano due decimali,
// che è come si leggono le quantità di cucina.
export const formatQta = (value) => {
  if (value == null || value === "") return "—";
  const n = Number(value);
  const decimali = n !== 0 && Math.abs(n) < 0.01 ? 4 : 2;
  return new Intl.NumberFormat("it-IT", { maximumFractionDigits: decimali }).format(n);
};

// 🔴 UN PESO CHE HA BISOGNO DI QUATTRO DECIMALI È NELL'UNITÀ SBAGLIATA —
// parole di Alessio, 30/08/2026, guardando «mancano 0.0002 kg» nel Magazzino.
//
// ⚠️ **Cambia solo COME SI SCRIVE, mai il dato**: sotto l'unità intera i chili
// diventano grammi e i litri millilitri, perché è così che una persona legge
// duecento milligrammi. Sopra, non si tocca niente.
// ⚠️ **E si ferma alle due unità che hanno un sottomultiplo naturale**: pezzi,
// mazzi e rotoli non ne hanno, e inventarne uno sarebbe peggio del problema.
const SOTTOMULTIPLO = { kg: ["g", 1000], l: ["ml", 1000] };

export function qtaConUnita(valore, unita) {
  if (valore == null || valore === "") return `— ${unita ?? ""}`.trim();
  const n = Number(valore);
  const giu = SOTTOMULTIPLO[unita];
  if (giu && n !== 0 && Math.abs(n) < 1) return `${formatQta(n * giu[1])} ${giu[0]}`;
  return `${formatQta(n)} ${unita ?? ""}`.trim();
}

// Una data senza ora («AAAA-MM-GG») è la mezzanotte di Greenwich: si legge in UTC,
// altrimenti su un telefono a ovest di Greenwich diventa il giorno prima.
// Un istante con l'ora si legge sul calendario italiano, ovunque sia il telefono.
export const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("it-IT", {
        dateStyle: "medium",
        timeZone: /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? "UTC" : "Europe/Rome",
      }).format(new Date(value))
    : "—";

// ---------------------------------------------------------------------
// Date "di calendario" nel fuso orario del locale
// ---------------------------------------------------------------------
// ⚠️ NON usare `new Date().toISOString().slice(0, 10)` per sapere che
// giorno è: quella è la data UTC, e l'Italia è avanti di 1-2 ore. Fra
// mezzanotte e le 02:00 restituisce IERI.
//
// Per un ufficio è ininfluente, per un'osteria che chiude all'una no: la
// prima nota di fine servizio, le registrazioni HACCP, le mance e i task
// finivano datati al giorno prima — senza errori e senza avvisi, su
// registri che devono reggere anni. Trovato nell'audit dell'08/08/2026 in
// 14 punti diversi.
//
// Queste funzioni leggono giorno, mese e anno dall'orologio locale, che è
// esattamente quello che intende una persona quando dice "oggi".
//
// 🔴 E QUI SI FERMANO, perché rispondono a UNA delle due domande. «Che
// giorno è» non è «che serata è»: alle 00:30, col locale aperto,
// `oggiLocale()` dice **domani**, ed è giusto — un giorno di calendario è
// cambiato davvero. Chi data un gesto della **cassa** o di un **conto**
// non vuole quella risposta: vuole `useGiornataOperativa()` in
// `lib/giornataOperativa.js`, che risponde come il database.
//
// ⚠️ DOVE `oggiLocale()` È LA RISPOSTA GIUSTA, e va lasciata: prenotazioni,
// turni e ferie, scadenze e adempimenti, fatture e spese dei fornitori,
// registrazioni HACCP, giorni bancari. Sono tutte cose che parlano di
// giorni di calendario, non di serate. *Uniformarle alla serata sarebbe un
// difetto, non una pulizia* — ed è scritto qui perché il prossimo che passa
// non lo faccia credendo di sistemare una dimenticanza.
// Il giorno di oggi a Roma, come Date a mezzogiorno: il fuso del telefono non sposta la data.
export const giornoDiRoma = (adesso = new Date()) => {
  const [a, m, g] = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" })
    .format(adesso)
    .split("-")
    .map(Number);
  return new Date(a, m - 1, g, 12);
};

export const dataLocale = (d = giornoDiRoma()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const oggiLocale = () => dataLocale();

// 🔴 QUANTI GIORNI MANCANO A UNA DATA «AAAA-MM-GG», contati sul calendario
//    italiano (notte del 28/10/2026). Era `(new Date(data) - new Date())`
//    in tre schermate: la data valeva la mezzanotte di Greenwich, quindi una
//    scadenza di oggi risultava «scaduta» dal pomeriggio e domani diventava
//    «0 giorni». Qui le due date sono tutt'e due a mezzogiorno di Greenwich:
//    la differenza e' sempre un numero intero di giorni, ora legale compresa.
export const giorniDaOggi = (data, oggi = oggiLocale()) =>
  Math.round((Date.parse(`${data}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / 86400000);

export const meseLocale = (d = giornoDiRoma()) => dataLocale(d).slice(0, 7);

// Primo giorno del mese corrente, in locale.
export const primoDelMeseLocale = (d = giornoDiRoma()) =>
  dataLocale(new Date(d.getFullYear(), d.getMonth(), 1));

// Data fra N giorni (N negativo = indietro), in locale.
export const traGiorniLocale = (giorni, d = giornoDiRoma()) => {
  const data = new Date(d);
  data.setDate(data.getDate() + giorni);
  return dataLocale(data);
};

// =====================================================================
// LE FATTURE AI CLIENTI (13/11/2026) — specchi dei vincoli della
// migrazione 20261113000002, iscritti in src/lib/calcoli/vocabolari.js.
// =====================================================================

// A che punto è una fattura emessa. Il numero arriva con «Emetti».
export const STATI_FATTURA_EMESSA = [
  { value: "bozza", label: "bozza" },
  { value: "da_inviare", label: "da inviare" },
  { value: "inviata", label: "inviata, in attesa dello SDI" },
  { value: "consegnata", label: "consegnata" },
  { value: "messa_a_disposizione", label: "messa a disposizione" },
  { value: "scartata", label: "scartata dallo SDI" },
];

// Come paga il cliente: i codici ufficiali della fattura elettronica.
export const MODALITA_PAGAMENTO_FATTURA = [
  { value: "MP01", label: "contanti" },
  { value: "MP02", label: "assegno" },
  { value: "MP05", label: "bonifico" },
  { value: "MP08", label: "carta" },
];

// L'IVA di una riga, in punti. 10 di partenza per la somministrazione.
export const ALIQUOTE_IVA_FATTURA = [22, 10, 5, 4, 0];

// Perché una riga è senza IVA: l'elenco ufficiale (tabella «Natura»).
export const NATURE_IVA = [
  { value: "N1", label: "N1 · esclusa (art. 15)" },
  { value: "N2.1", label: "N2.1 · non soggetta (artt. 7-7septies)" },
  { value: "N2.2", label: "N2.2 · non soggetta, altri casi" },
  { value: "N3.1", label: "N3.1 · non imponibile, esportazione" },
  { value: "N3.2", label: "N3.2 · non imponibile, cessione intracomunitaria" },
  { value: "N3.3", label: "N3.3 · non imponibile, verso San Marino" },
  { value: "N3.4", label: "N3.4 · non imponibile, assimilata all'esportazione" },
  { value: "N3.5", label: "N3.5 · non imponibile, dichiarazione d'intento" },
  { value: "N3.6", label: "N3.6 · non imponibile, altri casi" },
  { value: "N4", label: "N4 · esente" },
  { value: "N5", label: "N5 · regime del margine" },
  { value: "N6.1", label: "N6.1 · inversione contabile, rottami" },
  { value: "N6.2", label: "N6.2 · inversione contabile, oro e argento" },
  { value: "N6.3", label: "N6.3 · inversione contabile, subappalto edile" },
  { value: "N6.4", label: "N6.4 · inversione contabile, fabbricati" },
  { value: "N6.5", label: "N6.5 · inversione contabile, telefoni cellulari" },
  { value: "N6.6", label: "N6.6 · inversione contabile, prodotti elettronici" },
  { value: "N6.7", label: "N6.7 · inversione contabile, settore edile" },
  { value: "N6.8", label: "N6.8 · inversione contabile, settore energetico" },
  { value: "N6.9", label: "N6.9 · inversione contabile, altri casi" },
  { value: "N7", label: "N7 · IVA assolta in altro Stato UE" },
];

// La società ha un socio solo o più soci (dato del registro imprese).
export const SOCIO_UNICO = [
  { value: "SU", label: "socio unico" },
  { value: "SM", label: "più soci" },
];
