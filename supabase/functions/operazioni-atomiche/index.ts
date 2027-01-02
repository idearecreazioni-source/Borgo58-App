// Edge Function: operazioni-atomiche — il corridoio unico per le
// operazioni "tutto o niente" del gestionale.
//
// Giustificazione (Contratto Architetturale v2, §2): B4 — orchestrazione
// di scritture multi-tabella. Confermato da Alessio il 09/08/2026: il
// client non chiama mai direttamente la RPC di un'operazione
// multi-tabella — passa da qui. Dentro, ogni operazione resta UNA
// funzione Postgres (una chiamata RPC = una transazione): questo file
// non contiene logica di dominio e non deve mai contenerne.
//
// Regole del Contratto §6 rispettate da questo unico punto:
//  - verifica del JWT in un solo posto (non reimplementata per endpoint);
//  - formato di errore uniforme: { errore: { codice, messaggio } };
//  - nessuna autorizzazione duplicata: decidono la RLS e la funzione
//    Postgres, che riceve il JWT dell'utente REALE — mai service_role;
//  - nessun segreto nel codice (SUPABASE_URL/ANON_KEY sono iniettate
//    dall'ambiente, e la anon key non è un segreto).
//
// 🔴 QUESTO FILE STA NELLA ZONA D'OMBRA DEL SEGNALE DELLE LETTURE TAGLIATE
// (misurata il 19/08/2026, scritta il 20/08). Il gestionale ha un punto unico
// da cui passano le sue letture, e lì una risposta più corta del vero si
// denuncia da sola: le Edge Function **non passano di lì** — leggono con una
// chiave loro. Dal 20/08 qui dentro nasce anche lavoro nuovo
// (`duplica_ricetta`), quindi non è più solo un'eredità.
//
// ⚠️ La cosa utile non è «non può succedere», è **da cosa dipende**: oggi non
// morde perché le letture di queste operazioni sono piccole per costruzione —
// le righe di UNA ricetta, gli allegati di UNA mail. Cambia il giorno in cui
// un'operazione legge una tabella che **cresce nel tempo** (l'archivio
// intero, uno storico prezzi, un registro): quel giorno tornerebbe più corta
// senza che niente lo dica.
//
// ⚠️ Quindi, scrivendo un'operazione nuova, la domanda è: **questa lettura
// può tornare più corta senza dirlo?** Se sì, o si chiede `count=exact` e si
// confronta qui dentro, o si dichiara il taglio a chi legge il risultato.
//
// Per aggiungere un'operazione nuova: una riga nell'elenco OPERAZIONI.
// Può precedere la migrazione che crea la funzione Postgres: un nome in
// elenco senza funzione nel database è inerte (la chiamata fallisce con
// "funzione inesistente" e nessun client la invoca finché non viene
// attivata) — così il corridoio si ridistribuisce una volta per blocco di
// lavoro, non a ogni singola funzione.

import { createClient } from "npm:@supabase/supabase-js@2";
import { esitoVerificaUtente } from "./sessione.ts";

// Elenco CHIUSO delle operazioni invocabili. Tutto ciò che non è qui
// dentro riceve un rifiuto: il corridoio non è un passacarte generico
// verso qualunque RPC del database.
const OPERAZIONI = new Set([
  // Comande / cassa (attiva dall'09/08/2026)
  // IL CLIENTE PAGANTE DI UN TAVOLO (23/08/2026). Registrare un cliente
  // nuovo E attaccarlo al conto sono DUE tabelle: a meta' resterebbe una
  // scheda che non serve a niente, o un conto che dichiara un cliente
  // inesistente.
  "assegna_cliente_conto",
  "close_order_as_discount_gift",
  // Il magazzino scende da solo (13/08/2026): chiudere un conto pagato
  // non è più un update su una riga — tocca conto, lotti, movimenti e le
  // righe che non si è potuto scaricare. Quattro tabelle, una decisione.
  "close_order_paid",
  // 30/11/2026 — «Chiudi, pagamento in seguito»: chiudere il conto senza incasso (lo fa anche lo staff) e incassarlo dopo
  // (solo il titolare). Scrivono conto, magazzino, quote e registro insieme: stessa ragione di `close_order_paid`.
  "close_order_deferred",
  "incassa_conto_differito",
  // 01/12/2026 — lo stesso incasso, con uno sconto o un omaggio (stessa regola della Sala, senza riscaricare il magazzino).
  "incassa_conto_differito_con_sconto_omaggio",
  // Blocco 1 — cessioni intercompany e mance
  "create_intercompany_cession",
  "create_tip_distribution",
  // Blocco 2 — record + promemoria collegato
  "create_document",
  "create_fiscal_tool",
  "create_employee_document",
  "create_supplier_invoice",
  "pay_supplier_invoice",
  // Pagare una fattura a rate (24/12/2026, es. Klarna): la fattura pagata E
  // tutte le sue rate in prima nota, insieme. A meta' resterebbe una fattura
  // pagata senza rate, o rate senza fattura.
  "paga_fattura_a_rate",
  // Blocco 3 — cancellazioni con chiusura del promemoria
  "delete_document",
  "delete_fiscal_tool",
  "delete_employee_document",
  "delete_employee",
  "delete_supplier_invoice",
  // Blocco 4 — rifiniture
  "create_ingredient",
  "set_active_menu",
  "swap_recipe_steps",
  // Posta in arrivo (12/08/2026): confermare una mail crea il documento,
  // può creare il promemoria della scadenza e chiude la mail. Tre
  // scritture, una sola decisione di Alessio.
  "archivia_posta",
  // Posta in arrivo, seconda forma (12/08/2026): l'assistente propone
  // azioni e Alessio ne conferma una alla volta.
  "esegui_azione_posta",
  // Scadenziario (13/08/2026): chiudere una partita tocca la giacenza, i
  // movimenti e — se buttata — il registro HACCP. Tre scritture, una
  // sola decisione di Alessio.
  "chiudi_partita",
  // Il prodotto fermo (23/08/2026): le risposte che NON chiudono il
  // ciclo. Passano da qui anche quando toccano una tabella sola, perché è
  // la forma che rende l'elenco delle scritture controllabile.
  //
  // 🔴 `dichiara_trasformazione` è quella da non fraintendere: NON scala
  // il magazzino: lo scaricherà la registrazione della preparazione, e
  // scalare anche qui vorrebbe dire scalare due volte.
  "rimanda_partita",
  "abbatti_partita",
  "dichiara_trasformazione",
  // HACCP (13/08/2026): una lettura fuori range o una merce non conforme
  // aprono da sé la non conformità. Due tabelle, una decisione.
  "registra_temperatura",
  "registra_ricevimento_merci",
  // Ordini ai fornitori (14/08/2026): registrare un ordine tocca
  // l'ordine, le sue righe e la lista della spesa; annullarlo rimette le
  // righe da comprare. Il gestionale non manda niente — apre WhatsApp.
  "registra_ordine",
  "annulla_ordine",
  // Produzioni (14/08/2026): registrare un semilavorato scarica gli
  // ingredienti dai lotti, scrive i movimenti e crea il lotto nuovo col
  // suo costo. Quattro tabelle, un gesto in cucina.
  "registra_produzione",
  // La pianta viva (14/08/2026). Promuovere una disposizione a base tocca
  // la pianta e gli scostamenti; assegnare una prenotazione tocca la
  // prenotazione e le righe dei tavoli; aprire o spostare un conto tocca
  // il conto e i suoi tavoli. Tre tavoli accostati sono una comanda sola.
  "promuovi_disposizione",
  "assegna_prenotazione",
  // La prenotazione si prende guardando la sala (14/08/2026): al telefono
  // si toccano i tavoli e si scrive il nome. Prenotazione + righe dei
  // tavoli, una decisione sola.
  "crea_prenotazione_su_tavoli",
  "apri_conto",
  "sposta_conto",
  // La rotta economica (14/08/2026): creare una previsione scrive sei
  // tabelle (testata, personale, extra, costi fissi, linee accessorie,
  // dodici mesi) — a metà sarebbe una previsione che sembra buona.
  // Congelarla ne scrive due: i dodici mesi calcolati e poi il sigillo,
  // in quest'ordine, perché il sigillo rifiuta anche se stesso.
  "crea_scenario_proiezione",
  "congela_scenario",
  // E correggerla: le righe figlie si rifanno da capo, quindi tocca le
  // stesse sei tabelle. Su una previsione chiusa la respingono i trigger.
  "aggiorna_scenario_proiezione",
  // La tesoreria (15/08/2026). Contare il cassetto scrive il conteggio E
  // il movimento che porta a galla la differenza: se la seconda scrittura
  // mancasse, il saldo continuerebbe a dire un numero che il cassetto ha
  // gia' smentito, e alla settimana dopo la differenza si sommerebbe a se
  // stessa.
  "registra_conteggio_cassa",
  // Un versamento e' un TRASFERIMENTO: due movimenti, cassa giu' e banca
  // su. A meta' sarebbe denaro sparito da una parte e mai arrivato
  // dall'altra — l'incoerenza piu' facile da non notare, perche' ognuno
  // dei due saldi resta un numero plausibile.
  "versa_in_banca",
  // I prestiti di privati (22/08/2026). Il prestito e il movimento sono le
  // DUE META' DELLO STESSO FATTO: un prestito senza movimento sarebbe un
  // debito che nessun saldo vede, e un movimento senza prestito sarebbe
  // denaro che nessuno sa di dover restituire — e finirebbe fra gli
  // incassi, che e' proprio la confusione da togliere.
  "registra_prestito_privato",
  "registra_restituzione_prestito",
  // La sezione personale del titolare (15/08/2026). Il pareggio chiude la
  // nota E fa uscire il rimborso dalla cassa: a meta' resterebbe o un
  // debito gia' pagato che risulta ancora aperto, o soldi usciti dal
  // cassetto senza niente che dica perche'.
  "pareggia_anticipazione",
  // Blocco 1 del mandato di correzione (16/08/2026): un documento che ha
  // generato un effetto altrove o è respinto, o storna anche l'effetto
  // nella stessa transazione. `delete_anticipazione` tocca una tabella
  // sola e passa comunque di qui: il mandato chiede che il controllo
  // stia nella funzione e la funzione si chiami dal corridoio, perché è
  // la forma che rende l'elenco delle cancellazioni controllabile.
  "delete_anticipazione",
  // L'anticipo che paga la fattura (01/11/2026): la nota nasce E la fattura
  // collegata diventa «pagata (anticipo)», senza nessun movimento di cassa.
  // A meta' resterebbe una fattura ancora da pagare con la nota gia' scritta.
  "registra_anticipazione",
  // La spunta «investimento» con la sua voce (07/11/2026, parte 6 del piano):
  // la spunta sulla spesa E il collegamento alla voce, insieme. A meta'
  // resterebbe una spesa segnata senza voce, che il database rifiuta.
  "segna_investimento",
  "togli_investimento",
  // Dividere una spesa su più voci (12/11/2026): la spunta sulla spesa E
  // tutti i suoi collegamenti, sostituiti insieme. A meta' resterebbe una
  // spesa divisa per metà, che sembra giusta e non lo è.
  "dividi_spesa",
  // La bozza di una fattura ai clienti (13/11/2026): la testata E tutte le
  // sue righe, sostituite insieme. A meta' resterebbe una fattura con le
  // righe di prima, o senza righe.
  "salva_bozza_fattura",
  // Un invio di fattura rimasto a metà, sbloccato dal titolare dopo aver
  // guardato la posta inviata della PEC (13/11/2026): invio e fattura insieme.
  "sblocca_invio_fattura",
  // La fattura e i conti (13/11/2026, pezzo 5a): l'incasso di una fattura ai
  // clienti tocca la fattura, la prima nota e il movimento della banca.
  "incassa_fattura_da_movimento_banca",
  "incassa_da_soli_bonifici",
  "annulla_incasso_fattura",
  "incassa_fattura_a_mano",
  "annulla_pareggio_anticipazione",
  "annulla_pagamento_fattura",
  "delete_intercompany_cession",
  // Blocco 3 del mandato di correzione (16/08/2026). `annulla_prenotazione`
  // è nuova: annullare e liberare i tavoli erano due scritture separate dal
  // browser, e a metà restava una prenotazione annullata che teneva tavoli
  // veri senza che nessuna schermata lo dicesse. Le altre quattro esistono
  // da tempo e sono già atomiche dentro: cambia la strada da cui il
  // browser le chiama, ed è la forma che rende l'elenco controllabile.
  "annulla_prenotazione",
  "merge_customers",
  // Unire due voci doppie del Ricettario (02/01/2027): sposta ricette, bozze e
  // piatti e toglie la voce, tutto insieme.
  "unisci_categorie_ricetta",
  "unisci_sottocategorie_ricetta",
  "unisci_tag_ricetta",
  // La caparra entra in cassa (26/08/2026). `registra_caparra` tocca DUE
  // tabelle — la caparra e il movimento di cassa che ne nasce — ed e'
  // tutto-o-niente per senso: a meta' resterebbe o un numero che il cassetto
  // non conosce (com'era prima di oggi) o un incasso senza prenotazione.
  // `togli_caparra` ne tocca due allo stesso modo, perche' storna.
  "registra_caparra",
  "togli_caparra",
  // ⚠️ `close_shopping_list_item` NON C'È PIÙ (19/08/2026): l'ha
  // sostituita `chiudi_riga_lista`, che è la stessa cosa più i tre esiti e
  // l'uscita in prima nota. La vecchia è stata **cancellata dal database**,
  // non lasciata accanto: due modi di chiudere una riga, uno dei quali col
  // vocabolario vecchio e senza uscita, sarebbe il difetto che il mandato
  // chiude, ancora raggiungibile.
  "chiudi_riga_lista",
  "record_stock_consumption",
  "update_ingredient_price",
  // ⚠️ ECCEZIONE DICHIARATA (16/08/2026, decisione di Alessio su rilievo
  // del validatore): queste due scrivono UNA tabella sola — `tasks` — e
  // il Contratto non le obbligherebbe a passare di qui. Ci passano perché
  // sono tutto-o-niente per senso: chiudere un impegno ricorrente genera
  // il successivo, riaprirlo toglie quello già nato. Il Contratto §B4 NON
  // è stato allargato: «più di una tabella» è misurabile dal database e
  // la prova se ne costruisce l'elenco da sola, «tutto-o-niente» sarebbe
  // un giudizio da riscrivere a mano in un file.
  "completa_task",
  "riapri_task",
  // Le note di credito (17/08/2026, n. 8 del collaudo). `registra_nota_credito`
  // tocca due tabelle: la nota nasce e, se la fattura che corregge e'
  // ancora da pagare, si scala subito su di lei — a meta' resterebbe una
  // nota registrata che non abbassa niente, cioe' un «da pagare» che
  // mente. `elimina_nota_credito` ne tocca una sola e passa comunque di
  // qui, come `delete_anticipazione`: il controllo sta nella funzione, e
  // la forma e' quella che rende l'elenco delle cancellazioni
  // controllabile.
  "registra_nota_credito",
  "elimina_nota_credito",
  // Blocco 2 del mandato dei finger food (20/08/2026). Copiare una ricetta
  // tocca TRE tabelle — la scheda, le sue righe, i suoi passi — ed e'
  // tutto-o-niente per senso: a meta' resterebbe **una ricetta col nome
  // giusto e dentro niente**, cioe' nessun errore e un food cost di zero
  // euro che ha l'aria di essere un numero.
  "duplica_ricetta",
  // Un ingrediente si puo' togliere (24/08/2026, punto (a) del collaudo).
  // ⚠️ Tocca UNA tabella sola e passa comunque di qui, come
  // `elimina_nota_credito`: il controllo sta nella funzione — tredici
  // tabelle da guardare prima di cancellare — e la forma e' quella che
  // rende l'elenco delle cancellazioni controllabile.
  "elimina_ingrediente",
  // Blocco 1 del mandato del registratore (20/08/2026). Segnalare che uno
  // scontrino non e' uscito tocca due tabelle: il conto torna senza
  // documento E resta scritto chi l'ha detto. A meta' sarebbe o un conto
  // rimesso in elenco senza che si sappia perche', o una segnalazione che
  // non ha rimesso niente in elenco.
  "segnala_scontrino_non_uscito",
  // Blocco 1 del mandato dei preventivi (20/08/2026). Un preventivo e'
  // testata piu' righe: a meta' resterebbe il nome di un cliente senza
  // dentro niente, e un costo di zero euro che sembra un numero. La
  // versione nuova ne scrive due, e il collegamento fra le due e' la sola
  // cosa che conserva cosa era stato promesso e quando.
  "salva_preventivo",
  "nuova_versione_preventivo",
  // Blocco 4 (20/08/2026). Accettare tocca quattro tabelle: nasce l'evento in
  // calendario, il preventivo diventa accettato e si collega, e la spunta
  // «sala piena» si accende se la capienza e' esaurita. A meta' resterebbe o
  // un evento in sala che nessun preventivo rivendica, o un preventivo che si
  // dichiara accettato per una cena che in calendario non c'e'.
  "accetta_preventivo",
  // Blocco 1 del mandato dell'allineamento (20/08/2026). Dichiarare quanto
  // c'e' davvero scrive la correzione nel suo registro E muove le partite in
  // magazzino: a meta' resterebbe una partita scaricata che nessuna
  // correzione spiega, oppure una correzione registrata che non ha tolto
  // niente. Nessuna delle due sembrerebbe sbagliata guardando la schermata.
  "allinea_giacenza",
  // Gli allergeni al tavolo (24/08/2026). Togliere un allergene da una riga
  // scrive UNA riga per ogni ingrediente che quell'allergene lo porta: a
  // meta' resterebbe un piatto che dichiara «senza lattosio» con dentro
  // ancora la panna. Passa da qui anche se la tabella e' una sola, perche'
  // e' la forma che rende l'elenco delle scritture controllabile — e perche'
  // il supplemento lo deve leggere il database dal Ricettario, mai il tablet.
  "applica_sostituzione_riga",
  "togli_sostituzione_riga",
  // L'etichetta letta da una foto (25/08/2026): scrive gli allergeni sul
  // prodotto E l'origine di ciascuno in una seconda tabella.
  //
  // 🔴 A META' SAREBBE IL CASO PEGGIORE DI TUTTI: un prodotto con gli
  // allergeni cambiati e nessuna origine registrata si legge, in sala,
  // come un elenco messo da Alessio — cioè come una garanzia. Fra le due
  // metà, quella che non deve mai restare sola è la prima.
  //
  // ⚠️ Trovato da `tests/app/scritture-dal-corridoio.test.js`, non
  // rileggendo: la funzione era chiamata dritta dal browser.
  "applica_lettura_etichetta",
  // Una foto fa nascere un PRODOTTO e non un ingrediente (27/08/2026).
  // Tocca `ingredients`, `articoli_fornitore` e `allergeni_prodotto`: a
  // metà lascerebbe un prodotto appeso a un ingrediente che non c'è, oppure
  // un ingrediente nuovo senza il prodotto che l'ha fatto nascere — e
  // quest'ultimo è precisamente il difetto che l'operazione chiude.
  "registra_prodotto_letto",
  // I comandi vocali (26/08/2026). Confermare una cosa dettata la fa
  // succedere DAVVERO — allinea una giacenza, scrive una temperatura nel
  // registro HACCP, scarica del magazzino — e insieme aggiorna la riga
  // che la teneva in attesa. A meta' resterebbe o un gesto avvenuto che
  // continua a comparire fra le cose da confermare (e che qualcuno
  // confermerebbe una seconda volta), o una riga che si dichiara fatta
  // senza che niente sia successo.
  //
  // ⚠️ `annulla_azione_dettata` tocca UNA tabella sola e passa comunque di
  // qui, come `elimina_nota_credito`: sono le due facce dello stesso gesto
  // — Alessio guarda una cosa e dice si' o no — e separarle renderebbe
  // meta' di quel gesto invisibile nell'elenco delle scritture.
  // 🔴 `esegui_azione_dettata` e `annulla_azione_dettata` NON sono piu' qui
  // dal 06/09/2026 (SPEC-0013): eseguivano o annullavano UNA riga, e da
  // quando l'unita' che si approva e' l'appunto quella e' una seconda
  // porta che lo scavalca — su una lista da tre articoli avrebbe scritto
  // il primo lasciando gli altri due dentro un appunto a meta'. Al loro
  // posto ci sono `approva_appunto` e `scarta_appunto`, qui sotto.
  // ⚠️ Scegliere fra i candidati proposti ESEGUE, quindi è la stessa
  // scrittura di `esegui_azione_dettata` con una decisione in più davanti:
  // se uscisse da un'altra porta, metà dei gesti che scrivono a voce non
  // comparirebbe nell'elenco delle scritture.
  "scegli_per_azione_dettata",

  // SPEC-0013 — gli appunti vocali.
  // ⚠️ `approva_appunto` e' multi-tabella per costruzione: esegue TUTTI gli
  // elementi dell'appunto e li chiude, in una transazione sola. O entrano
  // tutti e tre gli articoli della lista, o non ne entra nessuno — a meta'
  // sarebbe un appunto sparito con solo una parte scritta, e nessuno che
  // sappia quale.
  // ⚠️ Le altre due toccano meno tabelle e passano comunque di qui, per la
  // ragione gia' scritta sopra: sono le altre facce dello stesso gesto —
  // Alessio guarda un appunto e lo approva, lo corregge o lo butta — e
  // farle uscire da un'altra porta renderebbe due terzi di quel gesto
  // invisibili nell'elenco delle scritture.
  "approva_appunto",
  "scarta_appunto",
  "correggi_elemento_appunto",
  // ⚠️ `chiudi_azione_a_mano` E' ENTRATA QUI IL 06/09: prima toccava una
  // riga sola, adesso ne tocca due — segna la riga come finita a mano e,
  // se era l'ultima, CHIUDE l'appunto. Senza la seconda scrittura un
  // appunto resterebbe aperto e vuoto nell'elenco, per sempre.
  "chiudi_azione_a_mano",

  // ⚠️ Tengono una tabella sola e passano comunque di qui, per la stessa
  // ragione delle due righe qui sopra: la caparra entra dal corridoio
  // (`registra_caparra`) e se ne va dal corridoio (`togli_caparra`) — se
  // la terza fine che puo' fare uscisse da un'altra porta, l'elenco delle
  // scritture che toccano quel denaro non sarebbe piu' completo.
  "trattieni_caparra",
  "annulla_trattenuta_caparra",
  "promuovi_bozza_ricetta",
  // ⚠️ Collegare un ingrediente scritto di una ricetta al magazzino
  // (20261025000020): la riga entra fra gli ingredienti veri ed esce da
  // quelli «da collegare», in una transazione. A meta' sarebbe lo stesso
  // ingrediente contato due volte, o sparito.
  "collega_ingrediente_ricetta",
  // ⚠️ La bozza da un link: bozza, ingredienti e passaggi in una
  // transazione (20261010000002). A meta' resterebbe una bozza col titolo e
  // senza ricetta, che sembra solo incompleta.
  "crea_bozza_da_lettura",
  // 🔴 Le spese «Da collocare» (20261011000002): il dato definitivo — un
  // movimento, un anticipo o un documento — e il segno sull'appunto in una
  // transazione. A meta' resterebbe un movimento scritto con l'appunto
  // ancora «da collocare», cioe' la stessa spesa collocabile una seconda
  // volta.
  "colloca_spesa",
  // 🔴 E la via di ritorno (20261011000003): togliere il movimento,
  // l'anticipo o il documento e riportare l'appunto fra quelli da
  // collocare, insieme. A meta' resterebbe un appunto «da collocare» con
  // il suo movimento ancora in prima nota: la stessa spesa contata due volte.
  "annulla_collocazione_spesa",
  // Una tabella sola, ma e' una cancellazione: passa di qui come le altre.
  "elimina_spesa_da_collocare",
  // 🔴 «Fallo a mano» di una spesa detta (20261027000002): la spesa entra
  // fra quelle da collocare e la cosa detta si chiude, in una transazione.
  // A meta' resterebbe la spesa scritta e l'appunto ancora da approvare: la
  // volta dopo, «Approva» la scriverebbe una seconda volta.
  "annota_spesa_dettata_a_mano",
  // Materiale ritirato e non pagato (20261225000003): la riga e il
  // promemoria che si chiude (o si riapre) insieme.
  "registra_materiale_ritirato",
  "togli_materiale_ritirato",
  // 🔴 La banca e le fatture entrano da file (20261024000001). Una fattura
  // elettronica può creare il fornitore E la fattura (col suo promemoria):
  // a meta' resterebbe un fornitore nato per niente, o una fattura senza
  // promemoria. Il bonifico che paga una fattura tocca fattura, prima nota
  // e movimento della banca; registrarne uno nuovo, prima nota e banca.
  "registra_fattura_elettronica",
  // La stessa registrazione, confermata dalla Posta per una fattura
  // arrivata via PEC (20261108000001): fornitore, fattura e proposta.
  "registra_fattura_dalla_posta",
  // Il tasto «Ignora le mail come questa» della Posta (11/11/2026): la regola
  // e la mail messa da parte, insieme.
  "aggiungi_filtro_posta",
  // Il Sì, il Non farlo o il Correggi su una proposta di MEMO per la Scheda
  // (20261121000002): la voce della Scheda e la proposta che si chiude, insieme.
  // A meta' resterebbe una voce scritta con la proposta ancora «in attesa», e
  // un secondo Sì la raddoppierebbe.
  "scheda_proposta_decidi",
  // Annullare un lotto di import dal Drive (20261122000001): i documenti del lotto
  // si tolgono e il lotto si segna annullato, insieme. A meta' resterebbe un lotto
  // «vivo» senza documenti, o documenti di un lotto gia' annullato.
  "import_lotto_annulla",
  "paga_fattura_da_movimento_banca",
  "registra_movimento_banca",
  // 🔴 La voce si chiude insieme al dato (20261026000002): una cosa detta a
  // MEMO e finita a mano sulla sua schermata — il movimento di prima nota o
  // la voce della spesa spicciola — e la chiusura dell'azione dettata, in
  // una transazione. Erano due chiamate: a meta' restava il dato scritto e
  // la cosa ancora da fare, e la volta dopo entrava una seconda volta.
  "registra_movimento_cassa",
  "aggiungi_spesa_spicciola",
  // 🔴 Il secondo lotto (20261027000001): le gemelle «_da_voce» chiudono la
  // cosa detta e chiamano la funzione di sempre, in una transazione. Senza
  // voce le schermate chiamano quella di sempre.
  "record_stock_consumption_da_voce",
  "allinea_giacenza_da_voce",
  "register_stock_delivery_da_voce",
  "registra_temperatura_da_voce",
  "registra_pulizia_da_voce",
  "add_shopping_list_item_da_voce",
]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// I rifiuti PREVISTI: il database che fa il suo mestiere, non un guasto.
// Non devono generare avvisi — se ne generassero, il rumore diventerebbe
// normale e il primo guasto vero passerebbe inosservato.
//   P0001 — messaggio scritto da noi ("Questo conto è già stato chiuso")
//   42501 — la RLS ha detto no ("solo il titolare")
//   23505 — un vincolo del locale (un solo conto aperto per tavolo)
//   23514 — un controllo di validità (quantità negativa, data impossibile)
const RIFIUTI_PREVISTI = new Set(["P0001", "42501", "23505", "23514"]);
// Restano guasti da allarme, ma il loro testo serve: `P0002` è una frase nostra e gli altri li traduce il client.
const DA_PASSARE = new Set(["P0002", "23502", "23503", "23P01"]);

function errore(status: number, codice: string, messaggio: string) {
  return new Response(JSON.stringify({ errore: { codice, messaggio } }), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return errore(405, "metodo", "Metodo non ammesso");

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!supabaseUrl || !supabaseAnon) {
    return errore(500, "config", "Configurazione dell'ambiente mancante");
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return errore(401, "auth", "Autenticazione mancante");

  // Client costruito con il token dell'UTENTE: da qui in poi RLS e
  // auth.uid() valgono dentro la funzione Postgres esattamente come se
  // la chiamata partisse dal tablet.
  const supabase = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: authHeader } },
  });

  // 🔴 «SESSIONE NON VALIDA» SOLO SE LO È — 10/09/2026. Prima qualunque
  //    errore della verifica diventava 401, anche un servizio di accesso
  //    che non rispondeva: misurato su una sessione valida (vedi
  //    `sessione.ts`). Quando non è un rifiuto, si scrive nel registro della
  //    funzione cosa è successo — nome, stato e codice, MAI il gettone —
  //    così la prossima volta la causa si legge invece di dedurla.
  const { data: utente, error: authError } = await supabase.auth.getUser();
  const esito = esitoVerificaUtente(authError, utente?.user);
  if (esito) {
    if (esito.stato !== 401) {
      console.error(JSON.stringify({
        evento: "verifica_utente_non_riuscita",
        nome: authError?.name ?? null,
        stato: (authError as { status?: number } | null)?.status ?? null,
        codice: (authError as { code?: string } | null)?.code ?? null,
        messaggio: authError?.message ?? null,
      }));
    }
    return errore(esito.stato, esito.codice, esito.messaggio);
  }

  let corpo;
  try {
    corpo = await req.json();
  } catch {
    return errore(400, "corpo", "Richiesta senza corpo JSON valido");
  }

  const operazione = corpo?.operazione;
  const parametri = corpo?.parametri ?? {};
  if (typeof operazione !== "string" || !OPERAZIONI.has(operazione)) {
    // 🔴 IL MESSAGGIO DICE COSA VUOL DIRE, dal 06/09/2026. Diceva
    //    «Operazione non ammessa», che a chi la legge suona come un
    //    permesso mancante — e manda a cercare nel posto sbagliato. La
    //    causa vera e' quasi sempre un'altra: il gestionale nel browser
    //    e' piu' avanti di questo corridoio, che non e' ancora stato
    //    installato. Successo davvero, e a trovarlo e' stato un tocco su
    //    «Approva» che non scriveva niente.
    return errore(404, "operazione",
      `Questo gestionale sa fare «${operazione}», ma la parte online non e' ancora ` +
      `stata aggiornata e non la conosce. NON e' stato scritto niente. ` +
      `Va installata la funzione «operazioni-atomiche».`);
  }

  const { data, error } = await supabase.rpc(operazione, parametri);
  if (error) {
    // Il messaggio della funzione Postgres è scritto per chi lavora in
    // sala (es. "Questo conto è già stato chiuso"): va restituito intatto.
    const previsto = RIFIUTI_PREVISTI.has(error.code ?? "");

    if (!previsto) {
      // Guasto vero: il titolare lo deve sapere adesso, non domani dal
      // sintomo. Un avviso che fallisce non deve però far fallire anche
      // la risposta: chi è in sala deve comunque vedere cos'è successo.
      try {
        const { error: avvisoNonScritto } = await supabase.rpc("segnala_allarme", {
          p_tipo: `corridoio_${operazione}`,
          p_messaggio:
            `L'operazione "${operazione}" si è fermata per un errore non previsto: ${error.message}`,
          p_dettagli: { operazione, codice: error.code ?? null },
        });
        if (avvisoNonScritto) console.error("allarme non registrato", avvisoNonScritto.message);
      } catch {
        // silenzio: l'allarme è un di più, l'operazione viene prima
      }
    }

    // Un guasto non previsto parla inglese: a chi è in sala va una frase italiana (il dettaglio è nell'allarme).
    return errore(previsto ? 409 : 500, error.code ?? "db",
      previsto || DA_PASSARE.has(error.code ?? "") ? error.message : "L'operazione non è riuscita. Controlla se risulta fatta e, se no, riprova.");
  }

  return new Response(JSON.stringify({ risultato: data ?? null }), {
    status: 200,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
});
