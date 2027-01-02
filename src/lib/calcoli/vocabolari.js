// Dove il gestionale ridice un elenco chiuso del database, e perché.
//
// ⚠️ IL PROBLEMA, terza ricomparsa in due giorni: un vocabolario chiuso vive
// in **tre** posti che devono restare d'accordo, e nessuno controllava che
// lo fossero.
//   1. il database decide (un tipo `enum` o un vincolo `check`);
//   2. una funzione ridice l'elenco, per dare un messaggio leggibile invece
//      di un errore di vincolo;
//   3. questo file di etichette italiane riempie il menu a tendina.
//
// E i tre sbagliano in modi diversi. Fra 1 e 2 l'errore è **rumoroso ma
// incomprensibile** (16/08 gli scarichi, 17/08 i metodi di pagamento). Fra 1
// e 3, se il JavaScript è più STRETTO l'errore è **silenzioso** — un valore
// legittimo non si può scegliere e nessuno lo scopre; se è più LARGO, il
// salvataggio fallisce sull'unica persona che ci prova. È quest'ultimo il
// caso trovato costruendo la rete: «Assegno», aggiunto il 17/08 ai metodi di
// pagamento, compariva anche nel menu della lista della spesa, dove il
// database ammette solo contante, bonifico e carta.
//
// ⚠️ PERCHÉ UNA RETE E NON UN «RIFLESSO». La regola del 16/08 dice che
// quando due posti direbbero la stessa cosa il secondo va reso un riflesso
// del primo, invece di costruirgli un guardiano. Qui non si applica, e il
// perché va scritto: i tre posti **non dicono la stessa cosa**. Il database
// dice *quali valori sono legali*; questo file dice *come si scrivono in
// italiano*, e un'etichetta italiana è roba della schermata. Ciò che si
// sovrappone è solo l'insieme delle chiavi — e su quello serve un guardiano.
//
// La rete è `tests/app/vocabolari.test.js`, e legge gli elenchi veri dal
// database (`vocabolari_chiusi()`, `guardie_vocabolario()`).

import {
  ALLERGENS,
  CASH_DIRECTIONS,
  CASH_DOCUMENT_TYPES,
  CLEANING_FREQUENCIES,
  COMPLIANCE_DOC_TYPES,
  CONSUMPTION_REASONS,
  CONTRACT_TYPES,
  COOKING_TECHNIQUES,
  CROP_STATUSES,
  DISCOUNT_GIFT_TYPES,
  EMPLOYEE_STATUSES,
  FISCAL_PAYMENT_METHODS,
  FISCAL_TOOL_CATEGORIES,
  FISCAL_TOOL_STATUSES,
  LEAVE_TYPES,
  MONTHS,
  NC_CATEGORIES,
  ORDER_DESTINATIONS,
  ORDER_PAYMENT_METHODS,
  ESITI_RIGA_LISTA,
  FONDI_ANTICIPO,
  MODALITA_PAGAMENTO_FATTURA,
  NATURE_IVA,
  SOCIO_UNICO,
  STATI_FATTURA_EMESSA,
  PAYMENT_METHODS,
  PEST_CONTROL_TYPES,
  LINEE_PREVISIONE,
  FORME_LINEA,
  RECIPE_TYPES,
  RESERVATION_STATUSES,
  RESERVATION_TYPES,
  SEASONS,
  STEP_PHASES,
  STORAGE_TYPES,
  SUPPLIER_CATEGORIES,
  TASK_CATEGORIES,
  TASK_LUOGHI,
  TASK_PRIORITIES,
  TASK_RICORRENZA_UNITA,
  TASK_SOLLECITO_UNITA,
  TASK_STATUSES,
  TIP_MEZZI,
  VIDEO_PLATFORMS,
} from "../constants";

// Ogni elenco di etichette dichiara QUALE colonna rispecchia. Il nome della
// costante è scritto a mano perché finisca nel messaggio di una prova rossa:
// «PAYMENT_METHODS non combacia» si legge, «la riga 14 non combacia» no.
// 🔴 «INGREDIENT_CATEGORIES» NON È PIÙ IN QUESTO ELENCO (27/08/2026), e va
// detto perché togliere una riga da una rete somiglia a indebolirla.
//
// Le categorie degli ingredienti sono diventate DATI — la tabella
// `categorie_ingrediente` — e il gestionale non le ridice più: le LEGGE
// (`listCategorieIngrediente()`). Quindi il disaccordo che questa rete
// sorveglia **non può più esistere**: non ci sono due elenchi da tenere
// d'accordo, ce n'è uno.
//
// ⚠️ Lasciarla qui avrebbe fatto il contrario di sorvegliare: il primo
// giorno in cui Alessio aggiunge una categoria, la prova sarebbe diventata
// ROSSA per un gesto legittimo — un allarme falso, cioè il modo in cui una
// rete viene spenta.
//
// ⚠️ Al suo posto c'è una prova che impedisce di rimettere un elenco statico
// in `constants.js`, in `tests/unita/vocabolari.test.js`: senza, fra sei mesi
// qualcuno lo riscrive credendo di sistemare qualcosa.
// 🔴 E DAL 29/08/2026 NON C'È PIÙ NEANCHE «UNITS», per la stessa ragione e
// con la stessa forma. Le unità di misura sono diventate dati
// (`unita_misura`) perché i materiali di consumo avessero le loro, e il
// gestionale le LEGGE con `useUnita()`.
//
// ⚠️ QUESTA RETE HA FATTO IL SUO MESTIERE PRIMA DI USCIRNE: è diventata rossa
// da sola nel momento in cui il database ha imparato «rotolo» e la schermata
// no — «il database ammette conf, m, paio, rotolo e la schermata non li offre
// — un valore legittimo che nessuno può scegliere, e in silenzio». Non è
// stata tolta per farla tacere: è stata tolta dopo aver seguito quello che
// diceva.
export const SPECCHIATI = [
  { costante: "STORAGE_TYPES", valori: STORAGE_TYPES, tabella: "ingredients", colonna: "storage_type" },
  { costante: "MONTHS", valori: MONTHS, tabella: "ingredients", colonna: "seasonality" },
  { costante: "ALLERGENS", valori: ALLERGENS, tabella: "ingredients", colonna: "allergens" },
  { costante: "SUPPLIER_CATEGORIES", valori: SUPPLIER_CATEGORIES, tabella: "suppliers", colonna: "category" },
  { costante: "LINEE_PREVISIONE", valori: LINEE_PREVISIONE, tabella: "scenario_linee_accessorie", colonna: "codice" },
  { costante: "FORME_LINEA", valori: FORME_LINEA, tabella: "scenario_linee_accessorie", colonna: "forma" },
  { costante: "RECIPE_TYPES", valori: RECIPE_TYPES, tabella: "recipes", colonna: "recipe_type" },
  // La bozza sceglie lo stesso tipo della ricetta che diventerà (25/10/2026):
  // un elenco solo, due colonne — se divergessero, una delle due righe è rossa.
  {
    costante: "RECIPE_TYPES",
    valori: RECIPE_TYPES,
    tabella: "bozze_ricetta",
    colonna: "tipo",
    daVersione: "20261025000050",
  },
  { costante: "SEASONS", valori: SEASONS, tabella: "recipes", colonna: "seasonality" },
  { costante: "VIDEO_PLATFORMS", valori: VIDEO_PLATFORMS, tabella: "recipe_videos", colonna: "platform" },
  { costante: "STEP_PHASES", valori: STEP_PHASES, tabella: "recipe_steps", colonna: "phase" },
  { costante: "COOKING_TECHNIQUES", valori: COOKING_TECHNIQUES, tabella: "recipe_steps", colonna: "technique" },
  { costante: "CONSUMPTION_REASONS", valori: CONSUMPTION_REASONS, tabella: "stock_consumptions", colonna: "reason" },
  { costante: "TIP_MEZZI", valori: TIP_MEZZI, tabella: "tips_collected", colonna: "mezzo" },
  // 🔴 I DUE METODI DI PAGAMENTO SONO TORNATI UNO, il 19/08 (decisione di
  // Alessio). Il 17/08 erano stati separati perché la lista della spesa
  // rifiutava l'assegno, e la separazione era giusta *allora*: quella
  // schermata non sapeva cosa farsene del mezzo — lo registrava e non ne
  // conseguiva niente. Da quando la chiusura scrive un'uscita vera in prima
  // nota, «con che cosa hai pagato» ha la stessa risposta in tutte e due, e
  // lo stesso elenco copre due tabelle.
  // ⚠️ La rete resta, e adesso sorveglia entrambe: se qualcuno riseparasse
  // i vincoli, una delle due righe qui sotto diventerebbe rossa.
  {
    costante: "PAYMENT_METHODS",
    valori: PAYMENT_METHODS,
    tabella: "supplier_invoices",
    colonna: "payment_method",
    // ⚠️ «anticipo» (01/11/2026) lo scrive solo `registra_anticipazione`,
    // quando una nota «Anticipo da rimborsarmi» paga la fattura: non e'
    // un modo di pagare che Alessio possa scegliere dal menu — senza una
    // nota dietro, la fattura risulterebbe pagata da nessuno.
    inPiuNelDatabase: ["anticipo", "a_rate"],
    perche: "«anticipo» è un riflesso scritto da registra_anticipazione e «a_rate» da paga_fattura_a_rate: non sono scelte del menu «Come paghi»",
  },
  { costante: "PAYMENT_METHODS", valori: PAYMENT_METHODS, tabella: "shopping_list_items", colonna: "payment_method" },
  { costante: "ESITI_RIGA_LISTA", valori: ESITI_RIGA_LISTA, tabella: "shopping_list_items", colonna: "esito" },
  // «Ho pagato io», in Cassa e in Fatture (13/11/2026): con che soldi.
  { costante: "FONDI_ANTICIPO", valori: FONDI_ANTICIPO, tabella: "anticipazioni_socio", colonna: "fondi" },
  // Le fatture ai clienti (13/11/2026, migrazione 20261113000002).
  { costante: "STATI_FATTURA_EMESSA", valori: STATI_FATTURA_EMESSA, tabella: "fatture_emesse", colonna: "stato" },
  { costante: "MODALITA_PAGAMENTO_FATTURA", valori: MODALITA_PAGAMENTO_FATTURA, tabella: "fatture_emesse", colonna: "modalita_pagamento" },
  { costante: "NATURE_IVA", valori: NATURE_IVA, tabella: "fatture_emesse_righe", colonna: "natura" },
  { costante: "SOCIO_UNICO", valori: SOCIO_UNICO, tabella: "entities", colonna: "socio_unico" },
  { costante: "CLEANING_FREQUENCIES", valori: CLEANING_FREQUENCIES, tabella: "haccp_cleaning_tasks", colonna: "frequency" },
  { costante: "PEST_CONTROL_TYPES", valori: PEST_CONTROL_TYPES, tabella: "haccp_pest_control_logs", colonna: "type" },
  { costante: "NC_CATEGORIES", valori: NC_CATEGORIES, tabella: "haccp_non_conformities", colonna: "category" },
  { costante: "CASH_DIRECTIONS", valori: CASH_DIRECTIONS, tabella: "cash_movements", colonna: "direction" },
  { costante: "CASH_DOCUMENT_TYPES", valori: CASH_DOCUMENT_TYPES, tabella: "cash_movements", colonna: "tipo_documento" },
  { costante: "DISCOUNT_GIFT_TYPES", valori: DISCOUNT_GIFT_TYPES, tabella: "discounts_gifts", colonna: "type" },
  { costante: "ORDER_DESTINATIONS", valori: ORDER_DESTINATIONS, tabella: "order_items", colonna: "destination" },
  {
    costante: "ORDER_PAYMENT_METHODS",
    valori: ORDER_PAYMENT_METHODS,
    tabella: "orders",
    colonna: "payment_method",
    // ⚠️ Il database ne ha uno in più — «misto» — e NON va offerto: è un
    // riflesso, lo scrive un trigger quando il conto si chiude con più di
    // una forma di pagamento (16/08). Offrirlo vorrebbe dire lasciar
    // scrivere a mano un valore che il database calcola da sé.
    inPiuNelDatabase: ["misto"],
    perche: "«misto» è un riflesso scritto dal trigger delle quote, non una scelta di chi chiude il conto",
  },
  { costante: "FISCAL_PAYMENT_METHODS", valori: FISCAL_PAYMENT_METHODS, tabella: "deductible_expenses", colonna: "payment_method" },
  { costante: "FISCAL_TOOL_CATEGORIES", valori: FISCAL_TOOL_CATEGORIES, tabella: "fiscal_tools", colonna: "category" },
  { costante: "FISCAL_TOOL_STATUSES", valori: FISCAL_TOOL_STATUSES, tabella: "fiscal_tools", colonna: "status" },
  { costante: "EMPLOYEE_STATUSES", valori: EMPLOYEE_STATUSES, tabella: "employees", colonna: "status" },
  { costante: "CONTRACT_TYPES", valori: CONTRACT_TYPES, tabella: "employees", colonna: "contract_type" },
  { costante: "LEAVE_TYPES", valori: LEAVE_TYPES, tabella: "employee_leaves", colonna: "leave_type" },
  { costante: "COMPLIANCE_DOC_TYPES", valori: COMPLIANCE_DOC_TYPES, tabella: "employee_documents", colonna: "doc_type" },
  { costante: "CROP_STATUSES", valori: CROP_STATUSES, tabella: "crops", colonna: "status" },
  { costante: "RESERVATION_TYPES", valori: RESERVATION_TYPES, tabella: "reservations", colonna: "type" },
  { costante: "RESERVATION_STATUSES", valori: RESERVATION_STATUSES, tabella: "reservations", colonna: "status" },
  { costante: "TASK_CATEGORIES", valori: TASK_CATEGORIES, tabella: "tasks", colonna: "category" },
  { costante: "TASK_LUOGHI", valori: TASK_LUOGHI, tabella: "tasks", colonna: "luogo" },
  { costante: "TASK_PRIORITIES", valori: TASK_PRIORITIES, tabella: "tasks", colonna: "priority" },
  { costante: "TASK_STATUSES", valori: TASK_STATUSES, tabella: "tasks", colonna: "status" },
  // 🔴 LA RICORRENZA HA CAMBIATO FORMA — 10/09/2026. Era una parola sola
  // fra quattro (`tasks.ricorrenza`); adesso sono due dati, quante volte e
  // di che cosa, e il vocabolario chiuso è il secondo.
  // ⚠️ `ricorrenza_ogni` NON è un vocabolario: è un numero con un limite,
  // e a sorvegliarlo c'è un vincolo che rifiuta lo zero — un elenco di
  // valori ammessi lì dentro non avrebbe senso.
  // ⚠️ E non c'è più nessun `ignora`: «non si ripete» adesso è le due
  // caselle vuote, non una voce del menu.
  {
    costante: "TASK_RICORRENZA_UNITA",
    valori: TASK_RICORRENZA_UNITA,
    tabella: "tasks",
    colonna: "ricorrenza_unita",
  },
  // 🔴 DUE ELENCHI SIMILI E NON UGUALI, ed è voluto: il sollecito ha in più
  //    minuti e ore. Un impegno che si ripete ogni dieci minuti non esiste;
  //    un sollecito sì. Sono due colonne diverse, quindi due specchi diversi
  //    — e la rete confronta ognuno col SUO vincolo, che è il modo in cui
  //    questa differenza resta voluta invece di diventare una divergenza.
  {
    costante: "TASK_SOLLECITO_UNITA",
    valori: TASK_SOLLECITO_UNITA,
    tabella: "tasks",
    colonna: "sollecito_unita",
    // 🔴 LA COLONNA ARRIVA CON UNA MIGRAZIONE, e finché quella non è
    //    applicata su un database il confronto non si può fare — non perché
    //    qualcosa non torni, ma perché non c'è ancora niente da confrontare.
    //    ⚠️ È la stessa forma delle ORFANE_PIANIFICATE (17/09): quale dei due
    //    momenti sia lo dice il REGISTRO DELLE MIGRAZIONI di quel database,
    //    non una data scritta a mano. Iscrivere subito e basta farebbe
    //    gridare la rete prima dell'applicazione; non iscrivere farebbe
    //    gridare il giorno dopo.
    daVersione: "20260920000005",
  },
];

// Gli elenchi di etichette che NON rispecchiano nessuna colonna, e la
// ragione di ciascuno (24/08/2026).
//
// 🔴 NASCE DA UNA RETE CHE HA FATTO IL SUO LAVORO: aggiungendo
// `RECIPE_STATI` la prova è diventata rossa da sola, com'era scritto che
// facesse. Ma il verdetto giusto qui non è «agganciala a una colonna» —
// quell'elenco una colonna non ce l'ha, e non deve averla.
//
// ⚠️ E LA DIFFERENZA CONTA, perché è la stessa distinzione del 17/08 fra
// un doppione e una rete: un elenco che rispecchia una colonna PUÒ
// divergere da lei, e allora va sorvegliato; un elenco DERIVATO da altre
// colonne non può divergere da niente, perché non c'è nessun secondo posto
// che dice la stessa cosa. Sorvegliarlo darebbe un allarme permanente su
// un caso legittimo — e un guardiano che grida sempre si impara a
// spegnere.
export const SPECCHI_ESENTI = [
  {
    costante: "RECIPE_CATEGORIES",
    perche:
      "dal 02/01/2027 le categorie sono righe di `categorie_ricetta` (chiave esterna, non un elenco chiuso): la costante resta solo come partenza mentre si leggono, o se la lettura non torna",
  },
  {
    costante: "RECIPE_STATI",
    perche:
      "non è un vocabolario del database: i quattro stati di una ricetta si DERIVANO da tre cose diverse — `pronta_per_carta` (booleano), `in_carta` (un riflesso scritto da un trigger) e `ritirata_il` (una data). Non esiste nessuna colonna «stato» con cui possano divergere, e crearne una distruggerebbe il riflesso, cioè l'unica ragione per cui oggi «in carta» non può mentire (16/08)",
  },
  {
    costante: "STATI_PREPARAZIONE",
    perche:
      "stessa ragione di `RECIPE_STATI`, di cui è la versione per le preparazioni (la sceglie `statiPerTipo`): i tre stati si DERIVANO dalle stesse colonne — `pronta_per_carta`, `in_carta`, `ritirata_il` — in `statoPerTipo`, e per una preparazione cambiano solo le parole. Nessuna colonna «stato» con cui possano divergere (14/09/2026, nata dal rosso della prova sul database della #82)",
  },
];

// Le funzioni che ridicono un elenco chiuso SENZA che debba combaciare con
// un vocabolario: sono due, e sono due cose diverse fra loro.
//
// ⚠️ Una rete che grida su un caso legittimo viene spenta. Ma un'eccezione
// senza la sua ragione scritta si allarga da sola, quindi ognuna ha la sua.
export const GUARDIE_ESENTI = [
  // ⚠️ IL SÌ DELLE PROPOSTE DI MEMO (21/11/2026, 20261121000002): non è il valore di una colonna ma il GESTO del
  //    titolare sulla proposta. Nessuna colonna ha «si», «no» e «correggi» come vocabolario.
  {
    funzione: "scheda_proposta_decidi",
    parametro: "p_esito",
    perche:
      "è il gesto del titolare sulla proposta — Sì, Non farlo, Correggi — e non il valore di una colonna: «si» e «correggi» finiscono entrambi nello stato «accettata» (correggi col testo cambiato), «no» in «rifiutata». Nessun vocabolario del database ha queste tre parole (21/11/2026)",
  },
  // ⚠️ LE TRE DEL PONTE (28/10/2026, 20261028000005): sono sottoinsiemi
  //    VOLUTI dei vocabolari di `lavori_stampa` e `dispositivi`, e la
  //    ragione è la stessa per tutte e tre — il ponte non può scrivere i
  //    valori che appartengono al gestionale.
  {
    funzione: "ponte_esito_lavoro",
    parametro: "p_stato",
    perche:
      "il ponte chiude un lavoro come stampato, fallito o incerto: «in_coda» e «in_corso» li scrive il gestionale quando lo accoda e quando il ponte lo prende, e «annullato» solo il titolare. Sono tre dei sei stati di lavoro_stato_noto, apposta",
  },
  {
    funzione: "ponte_esito_lavoro",
    parametro: "p_stato_dispositivo",
    perche:
      "non è una guardia che rifiuta ma una normalizzazione: i cinque stati che il ponte sa leggere da un apparecchio passano, tutto il resto diventa «sconosciuto» — il sesto valore di dispositivo_stato_noto, che il ponte non deve dichiarare da sé. Un valore inatteso non deve far fallire l'esito di un foglio uscito bene",
  },
  {
    funzione: "ponte_esito_lavoro",
    parametro: "p_errore_codice",
    perche:
      "normalizzazione come per lo stato dell'apparecchio: i sei codici che il ponte sa riconoscere passano, il resto diventa «sconosciuto», il settimo valore di lavoro_errore_noto. Rifiutare un codice nuovo lascerebbe il lavoro in corso, e dopo cinque minuti incerto",
  },
  {
    funzione: "chiedi_lavoro_dispositivo",
    parametro: "p_tipo",
    perche:
      "il titolare dalla pagina Stampanti chiede solo una prova di stampa o una lettura di stato: «comanda» e «biglietto del turno» li accoda il database quando il tablet invia, legati alle loro righe, e chiederli a mano darebbe un foglio senza niente dentro. Sono due dei quattro tipi di lavoro_tipo_di_questo_passo, apposta (29/10/2026, 20261029000001)",
  },
  {
    funzione: "voce_risolvi_piano",
    parametro: "p_tipo",
    perche:
      "non è una guardia ma un ramo: nomina i tipi di MEMO che parlano di una voce del piano che c'è già (piano_collega, piano_voce_aggiorna, piano_rate_ricalcola), un sottoinsieme apposta dei tipi di tipi_azione_vocale. Piano_voce_nuova la voce non ce l'ha ancora. La funzione la chiama solo voce_risolvi_dati, per questi tipi (08/11/2026; rate proposte 14/11/2026)",
  },
  {
    funzione: "chiudi_invio_fattura",
    parametro: "p_esito",
    perche:
      "chiude un invio di fattura ai clienti: partito, simulato o fallito sono tre dei quattro stati di fatture_emesse_invii_stato_check. Il quarto, «in_partenza», è lo stato di un invio APERTO, che lo scrive solo prepara_invio_fattura: chiuderlo «in partenza» non vorrebbe dire niente (13/11/2026, 20261113000005)",
  },
  {
    funzione: "dividi_spesa",
    parametro: "p_fonte",
    perche:
      "non è un vocabolario di una tabella ma i tre posti da cui viene una spesa del piano (prima_nota = cash_movements, anticipazione = anticipazioni_socio, fattura = supplier_invoices): ognuno è una colonna diversa di piano_collegamenti, e il vincolo piano_collegamento_una_origine è quello che li tiene. Gli stessi tre li nomina segna_investimento con i suoi rami (12/11/2026, 20261112000003)",
  },
  {
    funzione: "azione_domanda",
    parametro: "p_stato",
    perche:
      "non è una guardia ma un ramo: nomina i due stati in cui una cosa dettata sta ancora ASPETTANDO (in_attesa, fallita), che sono di proposito un sottoinsieme dei quattro stati possibili. Una riga già eseguita o annullata non chiede più niente, e la funzione risponde vuoto invece di rifiutare. ⚠️ E il verso conta: se un giorno nascesse un quinto stato in cui una riga aspetta, questa funzione direbbe «non chiede niente» — quindi il tipo nuovo va nominato anche qui (27/08/2026)",
  },
  {
    funzione: "azione_scelte",
    parametro: "p_tipo",
    perche:
      "non è una guardia ma un ramo, e nemmeno sui tipi di azione: elenca i tre tipi i cui candidati sono PRODOTTI (giacenza, merce_buttata, carico_merce), accanto ai rami che traducono i frigoriferi e le pulizie. È «di che natura è la cosa da scegliere», che è un'altra domanda da «che tipo di comando vocale è» — e il discriminante del 17/08 dice che allora non si fondono (27/08/2026)",
  },
  {
    funzione: "annulla_prenotazione",
    parametro: "p_stato",
    perche:
      "non valida un vocabolario: accetta di proposito SOLO i due stati in cui si può annullare (annullata, rifiutata), che sono un sottoinsieme voluto degli stati di una prenotazione",
  },
  {
    funzione: "chiudi_riga_lista",
    parametro: "p_esito",
    perche:
      "i tre esiti che si SCELGONO chiudendo a mano (comprata, gratis, non_presa) non sono i tre che si possono SCRIVERE nella colonna: «non_presa» cancella la riga e non lascia un esito, e «arrivata_con_documento» lo scrive il gestionale quando la merce arriva con una fattura, non chi chiude. Sono due elenchi che rispondono a due domande diverse — e il 17/08 il discriminante dice che allora non si fondono",
  },
  {
    funzione: "check_recipe_component",
    parametro: "p_type",
    perche:
      "elenca cosa PUÒ STARE DENTRO un'altra ricetta (preparazione, finger), che è di proposito un sottoinsieme dei tipi di ricetta: un piatto finito è un tipo legittimo e non può essere un componente. Sono due domande diverse — «che ricetta è» e «può entrare in un'altra» — e il discriminante del 17/08 dice che allora non si fondono. ⚠️ E il verso conta: la funzione elenca ciò che è ammesso, quindi un tipo nuovo domani sarebbe rifiutato finché nessuno lo nomina lì (19/08/2026, blocco 1 dei finger food)",
  },
  {
    funzione: "close_order_paid",
    parametro: "p_payment_method",
    perche:
      "elenca come il cliente può pagare ADESSO, in sala (contante, carta), che dal 26/08/2026 è di proposito un sottoinsieme di ciò che `order_payments.mezzo` ammette: il terzo valore, «caparra», è una quota già saldata settimane prima e non un modo di pagare che un cameriere possa scegliere. Lo scrive solo il gestionale, quando Alessio conferma lo scalo. Sono due domande diverse — «come stai pagando» e «come è stata saldata questa quota» — e il discriminante del 17/08 dice che allora non si fondono. ⚠️ E il verso conta: se un giorno la guardia venisse allargata a «caparra», un cameriere potrebbe chiudere un conto dichiarando una caparra che non esiste",
  },
  {
    funzione: "incassa_conto_differito",
    parametro: "p_payment_method",
    perche:
      "è la stessa domanda di close_order_paid — come sta pagando il titolare ADESSO, quando incassa un conto «da incassare» (contante, carta) — e per la stessa ragione è di proposito un sottoinsieme di ciò che `order_payments.mezzo` ammette: «caparra» è una quota già saldata, che scrive solo il gestionale quando si scala una caparra, mai un gesto di chi incassa (30/11/2026)",
  },
  {
    funzione: "incassa_conto_differito_con_sconto_omaggio",
    parametro: "p_payment_method",
    perche:
      "è la stessa domanda di incassa_conto_differito — come sta pagando il titolare ADESSO, quando incassa con uno sconto un conto «da incassare» (contante, carta) — e per la stessa ragione è di proposito un sottoinsieme di ciò che `order_payments.mezzo` ammette: «caparra» è una quota già saldata, che scrive solo il gestionale quando si scala una caparra, mai un gesto di chi incassa (01/12/2026)",
  },
  {
    funzione: "voce_risolvi_operazione",
    parametro: "p_tipo",
    perche:
      "non valida niente: e' un ramo che sceglie quali tipi di azione vocale vogliono il mezzo di pagamento o una data prima di essere scritti (caparra, mancia, nota di credito, uscita prevista) — un sottoinsieme voluto dei tipi accesi. E come per voce_risolvi_dati il vocabolario dei tipi vive in `tipi_azione_vocale`, una tabella e non un vincolo `check`, quindi non esiste nessun insieme del database con cui questa guardia potrebbe combaciare (25/10/2026, blocco 1 di MEMO)",
  },
  {
    funzione: "voce_risolvi_dati",
    parametro: "p_tipo",
    perche:
      "non valida niente e non rifiuta niente: elenca i tipi di azione vocale che nominano qualcosa del catalogo — un prodotto (giacenza, merce_buttata, carico_merce), un frigo, una pulizia, una causale, e dal 29/08/2026 una preparazione da segnare fra le cose da fare — per tradurre il numero del catalogo nell'identificativo vero. Gli altri passano di lì e ne escono intatti. ⚠️ QUI C'ERA UN CONTEGGIO («gli altri otto tipi»), ed è diventato falso il giorno stesso in cui è stato aggiunto un tipo: un numero scritto in un commento è una frase destinata a diventare falsa, e quanti sono lo dice `tipi_azione_vocale`. ⚠️ E il vocabolario dei tipi non è nemmeno un vincolo `check`: vive in `tipi_azione_vocale`, una tabella, perché aggiungere un'azione deve essere una riga e non una migrazione — quindi non esiste nessun insieme del database con cui questa guardia potrebbe combaciare (26/08/2026, i comandi vocali)",
  },
];

// ---------------------------------------------------------------------
// La regola della rete, come funzione pura
// ---------------------------------------------------------------------
//
// ⚠️ STA QUI E NON DENTRO LA PROVA, e la ragione è duplice.
//   · Perché la si possa provare AL CONTRARIO senza rompere niente: una
//     rete che non è mai stata vista scattare è una rete di cui non si sa
//     se scatta. Provarla mutando i file dell'app significherebbe far
//     comparire menu rotti sotto le mani di chi sta collaudando — il dev
//     server gira dalla stessa cartella.
//   · Perché la regola sia leggibile in un posto invece che sparsa fra le
//     asserzioni di un file di prove.

const chiaviDi = (elenco, ignora = []) =>
  [...new Set(elenco.map((v) => v.value).filter((v) => !ignora.includes(v)))].sort();

/**
 * Confronta gli elenchi di etichette col vocabolario vero del database.
 * Restituisce le frasi dei problemi trovati — vuoto se tutto combacia.
 *
 * `vocabolari` è quello che risponde `vocabolari_chiusi()`:
 * `[{ tabella, colonna, valori: [...] }]`.
 */
/**
 * @param specchiati gli elenchi dichiarati
 * @param vocabolari cosa dice il database ADESSO
 * @param versioniApplicate le migrazioni di QUESTO database, per sapere se
 *   una colonna pianificata è già arrivata. Se non si passano, gli specchi
 *   pianificati si guardano lo stesso: è il caso di chi vuole il conto
 *   intero.
 */
export function problemiVocabolari(specchiati, vocabolari, versioniApplicate = null) {
  const problemi = [];
  const viste = versioniApplicate ? new Set(versioniApplicate) : null;
  for (const s of specchiati) {
    // ⚠️ Uno specchio che aspetta la sua migrazione non è un problema: è un
    //    lavoro non ancora applicato QUI. Appena la versione compare nel
    //    registro, il confronto riparte da solo — e se la colonna non
    //    arrivasse, a gridare sarebbe la rete delle migrazioni, non questa.
    if (s.daVersione && viste && !viste.has(s.daVersione)) continue;
    const riga = vocabolari.find((v) => v.tabella === s.tabella && v.colonna === s.colonna);
    if (!riga) {
      problemi.push(`${s.costante}: ${s.tabella}.${s.colonna} non è un vocabolario chiuso del database`);
      continue;
    }
    const nelDatabase = [...riga.valori].sort();
    const nellaSchermata = chiaviDi(s.valori, s.ignora ?? []);
    // I valori dichiarati «in più nel database» sono quelli che il
    // gestionale non deve offrire perché li scrive lui (un riflesso).
    const attesi = nelDatabase.filter((v) => !(s.inPiuNelDatabase ?? []).includes(v));

    const mancanti = attesi.filter((v) => !nellaSchermata.includes(v));
    const inventati = nellaSchermata.filter((v) => !nelDatabase.includes(v));

    if (mancanti.length) {
      problemi.push(
        `${s.costante} (${s.tabella}.${s.colonna}): il database ammette ${mancanti.join(", ")} ` +
          "e la schermata non li offre — un valore legittimo che nessuno può scegliere, e in silenzio"
      );
    }
    if (inventati.length) {
      problemi.push(
        `${s.costante} (${s.tabella}.${s.colonna}): la schermata offre ${inventati.join(", ")} ` +
          "e il database li rifiuta — il salvataggio fallisce su chi ci prova"
      );
    }
  }
  return problemi;
}

/**
 * Le guardie di funzione che non dicono quello che dice il database.
 *
 * ⚠️ Nessun accoppiamento dichiarato fra funzione e colonna: si pretende che
 * l'insieme di valori della guardia sia **uguale** a quello di qualche
 * vocabolario. Allargare la funzione e non il vincolo (o il contrario) rompe
 * l'uguaglianza, e nessun elenco scritto a mano deve restare aggiornato
 * perché la rete funzioni.
 */
export function guardieSospette(guardie, vocabolari, esenti = GUARDIE_ESENTI) {
  const insiemi = new Set(vocabolari.map((v) => [...v.valori].sort().join(" ")));
  const esentate = new Set(esenti.map((g) => `${g.funzione}.${g.parametro}`));
  return guardie
    .filter((g) => !esentate.has(`${g.funzione}.${g.parametro}`))
    .filter((g) => !insiemi.has([...g.valori].sort().join(" ")))
    .map((g) => `${g.funzione}(${g.parametro}) accetta ${g.valori.join(", ")}`);
}

/**
 * Gli elenchi di etichette esportati da `constants.js` che nessuno ha
 * dichiarato. Il lato JavaScript si costruisce da solo: si guarda cosa il
 * modulo esporta, non un elenco scritto a mano — aggiungere un menu a
 * tendina nuovo e non dichiararlo diventa rosso.
 */
// 🔴 LE CATEGORIE DEGLI INGREDIENTI NON DEVONO TORNARE UN ELENCO NEL CODICE.
//
// Dal 27/08/2026 sono DATI, e il gestionale le LEGGE. Rimettere un elenco
// statico non darebbe nessun errore: darebbe una seconda verità che resta
// indietro appena Alessio ne aggiunge una — cioè un valore legittimo che non
// si può scegliere, il caso SILENZIOSO fra i due che questa rete chiude.
//
// ⚠️ È UNA FUNZIONE PURA CHE RICEVE IL MODULO, e non un controllo scritto
// dentro la prova, per la stessa ragione dichiarata in cima a questo file:
// così si può provare AL CONTRARIO su un modulo inventato, senza rompere
// `constants.js` — che è il file da cui il gestionale prende i menu mentre
// qualcuno lo sta collaudando.
export function elenchiDiCategorieNelCodice(moduloCostanti) {
  return Object.keys(moduloCostanti)
    .filter((k) => /INGREDIENT_CATEG/i.test(k) || /^UNITS$/.test(k))
    .sort();
}

export function specchiNonDichiarati(moduloCostanti, specchiati, esenti = SPECCHI_ESENTI) {
  const dichiarati = new Set([
    ...specchiati.map((s) => s.costante),
    // ⚠️ Gli esenti sono DICHIARATI, non invisibili: stanno in un elenco
    // con la loro ragione accanto, come le guardie. Un'eccezione senza la
    // sua ragione scritta si allarga da sola.
    ...esenti.map((e) => e.costante),
  ]);
  return Object.entries(moduloCostanti)
    .filter(
      ([, v]) =>
        Array.isArray(v) && v.length > 0 && v.every((r) => r && typeof r === "object" && "value" in r)
    )
    .map(([nome]) => nome)
    .filter((n) => !dichiarati.has(n));
}

// ⚠️ QUEL CHE LA RETE NON COPRE, dichiarato perché non sembri coperto: la
// rete controlla i VALORI, non a quale colonna una schermata li applica.
// Usare l'elenco giusto contro la colonna sbagliata resta possibile — ma
// sbaglia **rumorosamente**, perché il database rifiuta al primo tentativo.
// È il caso silenzioso quello che la rete chiude.
export const LIMITE_DICHIARATO =
  "La rete confronta gli insiemi di valori. Non sa quale schermata usa quale elenco: " +
  "se un elenco venisse usato per la colonna sbagliata, il database rifiuterebbe al " +
  "primo salvataggio — rumorosamente, non in silenzio.";
