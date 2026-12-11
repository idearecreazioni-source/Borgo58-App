# Le decisioni di Alessio

Quello che Alessio ha deciso sul gestionale, e che vale finché non lo
cambia lui. In vigore salvo dove segnato **SUPERATA**.

⚠️ **Perché questo file esiste.** In un solo giorno — il 25/08/2026 — due
sue decisioni sono state scavalcate: la schermata dei conti correnti e il
blocco del menu sugli allergeni. Non per malafede e non per distrazione:
**Alessio non può ricordarsele tutte, e ogni chat nuova parte da zero.**
Una decisione che vive solo nella memoria di una conversazione finita è
una decisione che verrà rovesciata senza che nessuno se ne accorga.

---

## La stima, e il confronto che la tiene onesta

* 🔴 **31/08 — SI DÀ UNA STIMA DI QUANTO CI VUOLE, E IN FONDO AL RIEPILOGO SI
SCRIVE QUANTO CI È VOLUTO DAVVERO.** Regola di Alessio, e vale **da oggi e per
sempre, non solo sul mandato in cui è nata**.
  * **QUANDO**: subito dopo il blocco 0 — cioè **appena si è misurato lo stato
    e verificate le premesse**, mai prima. *Una stima fatta senza aver
    misurato è un numero inventato*, e un numero inventato non è una stima: è
    una rassicurazione.
  * **COSA**: quanto ci vuole per il **mandato intero**, non per il pezzo che
    si sta guardando.
  * **E POI IL CONFRONTO**, come riga di chiusura del riepilogo: *quanto avevo
    stimato · quanto ci ho messo · la differenza*.
  ⚠️ **IL CONFRONTO È LA REGOLA, non un di più.** Senza, sbagliare la stima
  non costa niente, e la volta dopo si sbaglia uguale: è la stessa forma per
  cui in questo progetto un conteggio scritto a mano invecchia finché
  qualcuno non lo rimisura. *Una stima che nessuno confronta non è una
  previsione, è un augurio.*
  ⚠️ **E la differenza si scrive anche quando è brutta.** Una stima sbagliata
  del doppio, dichiarata, vale più di una stima aggiustata dopo: la seconda
  non insegna niente a nessuno.

---

## Come si usa — la regola

1. **Ogni decisione di Alessio si aggiunge qui NELLO STESSO MANDATO in
   cui nasce**, come già si fa per i quesiti dei consulenti. Non «alla
   fine», non «quando si tocca quel modulo»: subito, dov'è nata.
2. **Nessun importo.** Questo repository è pubblico.
3. **Prima di lavorare su un modulo, si LEGGONO le voci che lo
   riguardano.** Non si va a memoria.
4. 🔴 **Se stai per contraddire una voce in vigore, FERMATI e chiedi.**
   Vale **anche se la tua strada è più prudente** — anzi: soprattutto
   allora, perché è il caso in cui sembra di star facendo un favore. *Il
   blocco del menu sugli allergeni era prudente ed era sbagliato lo
   stesso.*
5. **Nel riepilogo di consegna si dichiara quali voci si sono toccate.**
6. **Vale anche per il validatore**: legge questo file prima di scrivere
   un mandato, invece di fidarsi delle proprie note.
7. 🔴 **Ogni mandato, prima di partire, legge [`RICHIESTE.md`](RICHIESTE.md);
   ogni riepilogo aggiorna lo stato di quelle che ha chiuso.** Una richiesta
   che nessun mandato ha ancora raccolto resta lì **visibile**, non sparisce.
   ⚠️ Nasce il 29/08/2026 da un difetto misurato: Alessio ha nominato **due**
   cose che aveva deciso in chat passate — il doppio colore sui tavoli e una
   modifica all'Agenda — e **nessuna delle due era mai arrivata in un
   mandato**. Vivevano dentro una conversazione, e le conversazioni
   finiscono. ⚠️ E una richiesta fatta **si segna fatta, non si cancella**:
   *una richiesta cancellata non si distingue da una dimenticata.*

---

## Gli altri tre file, e perché non sono questo

⚠️ In `docs/` ci sono altri posti che parlano di decisioni. Non sono
doppioni: rispondono a domande diverse, e confonderli fa cercare nel
posto sbagliato.

| file | risponde a |
|---|---|
| **questo** | «cosa ha deciso Alessio, prima che io ci metta le mani?» |
| [`decisioni_rovesciate.md`](decisioni_rovesciate.md) | «questa decisione l'abbiamo già cambiata prima? e perché?» |
| [`CODA_E_DECISIONI.md`](CODA_E_DECISIONI.md) | «cosa resta da fare, e quali scelte tecniche sono ancora aperte?» |
| [`CONTRATTO.md`](CONTRATTO.md) | «cosa dice l'architettura, che nessuna sessione può cambiare da sola?» |
| [`RICHIESTE.md`](RICHIESTE.md) | «cosa mi ha chiesto Alessio e non e ancora fatto?» |

⚠️ **Il primo dei tre è quello che conta di più quando questo file tace**:
un rovesciamento racconta *cosa è cambiato*, non *cosa vale adesso* — ma
è lì che stanno le decisioni dei giorni che qui sono scoperti.

---

## Le frasi che dichiarano uno stato

* 🔴 **30/08 — UNA FRASE SCRITTA A MANO CHE DICHIARA UNO STATO È DESTINATA A
DIVENTARE FALSA.** Non si scrive a mano: **si chiede al gestionale**. Dove non
si può, la frase porta accanto **la data in cui era vera**.
  La regola nasce da due casi dello stesso giorno: `DECISIONI.md` dichiarava
  che la migrazione `20260828000008` non era ancora entrata in produzione, e
  quella migrazione c'era da due giorni; e i quattro riepiloghi del 30/08 dicevano «nessuna
  migrazione applicata», che è diventato falso **cinque minuti dopo**.
  ⚠️ **IL TELAIO, misurato prima di correggere**: nei documenti **vivi** —
  quelli che dichiarano cosa vale adesso — le frasi che dicono cosa c'è in
  produzione erano **22**, di cui **12 senza la data accanto**. Di quelle,
  **sei** dicevano «non ancora in produzione» di una migrazione che invece
  c'era: **sei su sei false**, controllate una per una sul database vero.
  ⚠️ **E la distinzione che rende il conto onesto**: un **riepilogo di
  consegna** ha la data nel nome del file, quindi le sue frasi sono una
  fotografia **per costruzione** — «aspetta il push» scritto il 18/08 è un
  fatto del 18/08, non una bugia di oggi. Un **documento vivo** no. Il primo
  setaccio non distingueva i due e contava **602** frasi, fra cui le 369 righe
  «non è stato verificato» delle riletture, che parlano di un atto passato e
  devono restare.
  ✅ **La famiglia più affilata è una rete**, non un proposito:
  `tests/unita/frasi-sullo-stato.test.js` diventa rossa se un documento vivo
  scrive quella frase nominando una migrazione.
  * 🔴 **31/08 — QUELLA FRASE NON SI SCRIVE MAI, e la rete non chiede più
    niente a nessun database.** Scelta da Alessio fra le due strade che gli
    erano state poste, dopo che il 30/08 era stato dichiarato il limite: la
    rete interrogava il progetto di **PROVA**, quindi nella finestra fra i due
    — una migrazione applicata alla prova e non ancora al gestionale vero —
    avrebbe accusato di bugia una frase **vera**. *Un guardiano che grida su
    chi ha ragione si impara a spegnere.*
    ⚠️ **Le due strade erano**: (a) farle interrogare la produzione, (b)
    scrivere nella regola che la frase non si scrive e chiedere al gestionale.
    Ha scelto la (b), e regge meglio per tre ragioni: **non esiste più nessuna
    finestra** (la frase è vietata sempre, non a seconda di quando la si
    guarda); la (a) avrebbe messo le credenziali della **produzione** dentro
    una prova automatica, che in questo progetto ha un controllo apposta per
    starne lontana; e senza database la rete smette di essere una prova
    sull'app e diventa una **prova pura**, che gira a ogni commit dentro il
    gancio invece che solo con `npm run test:app`.
    ⚠️ **Cosa si perde, dichiarato**: prima la rete diceva *«questa frase è
    FALSA»*, adesso dice *«questa frase non si scrive»*. È più severa e sa
    meno. Chi vuole sapere cosa c'è in produzione lo chiede al gestionale con
    `npm run migra`, che guarda il database vero.
    ⚠️ **Il numero della migrazione sulla riga è ciò che distingue una
    dichiarazione da una CITAZIONE**, ed è quello che permette a questa regola
    di essere scritta: le due righe qui sopra nominano la frase per
    spiegarla, e non portano nessun numero. Misurato il 31/08 prima di
    costruire.
    ✅ **Provata con due rotture su controlli diversi**, che rendono rosse due
    prove diverse: una frase scritta apposta in un documento vivo fa fallire
    il controllo dei documenti, il setaccio spento fa fallire la prova al
    contrario. Più la prova che non dipende più dal database: una versione
    **inventata** (`20991231000099`, che nessun database ha) viene presa lo
    stesso.
  ⚠️ **Il limite è dichiarato**: copre solo le frasi che nominano una
  migrazione. «Zero prodotti», «nessun conto» non hanno un nome da riconoscere
  e restano affidate alla regola scritta.

## Copertura

⚠️ **Denso dal 14/08/2026 in poi.** Se lavori su un modulo e non trovi
voci qui ma sospetti che una decisione esista, **CHIEDI invece di
dedurre**.

✅ **IL BUCO DEL 14-21 AGOSTO È STATO RECUPERATO il 26/08.** Fino ad
allora quei giorni — la sala, la pianta, i colori dei tavoli, i coperti —
avevano **due voci in otto giorni** contro le 41 del solo 25 agosto.

Come è stato fatto, perché conta: le decisioni non erano perse, stavano
in [`decisioni_rovesciate.md`](decisioni_rovesciate.md), che di quel
periodo ha **24 sezioni**. Sono state lette **una per una** e riscritte
qui come decisioni in vigore — perché un rovesciamento racconta *cosa è
cambiato* e questo file dice *cosa vale adesso*, e sono due forme diverse
che non si copiano l'una nell'altra.

⚠️ **E «nomina Alessio» non voleva dire «è una sua decisione»**: leggendole,
**20 delle 24 lo erano**. Le altre quattro sono correzioni tecniche e
restano dove stanno — il colore del conto aperto in Comande (n. 6), il
preventivo senza allegato (n. 20), il file orfano nel deposito (n. 22); e
della n. 4 è stata portata su la sola parte che ha misurato lui, cioè i
5,3 mm provati con le mani.

⚠️ **Il conteggio è un pavimento**: sono le voci che quel file racconta.
Una sua decisione presa in quei giorni e mai rovesciata non compare lì, e
quindi non è stata contata.

✅ **E IL DIFETTO CHE ERA STATO TROVATO IN [`decisioni_rovesciate.md`](decisioni_rovesciate.md)
È CHIUSO dal 27/08**: l'indice di quel file era scritto a mano e si era
fermato al 21/08, quindi rispondeva «no, è la prima volta» su decisioni già
rovesciate. Adesso **si genera** (`npm run indice`), e una prova automatica
diventa rossa da sola se resta indietro.

⚠️ **Qui non c'è più nessun conteggio, ed è voluto.** La nota che stava in
questo punto diceva «48 sezioni, 18 nell'indice, un numero doppio»: erano
numeri veri il 26/08 e falsi il giorno dopo. *Un numero scritto in un commento
è una frase destinata a diventare falsa.* Quanti sono lo dice il file stesso,
in cima alla sua tabella.

⚠️ **I numeri usati due volte e i buchi NON si rinumerano** (decisione di
Alessio, 27/08): ogni riepilogo già scritto li cita, e rinumerare romperebbe
le citazioni. Si distinguono con la data.

---

## Allergeni

* 24/08 — La compilazione degli allergeni è AUTOMATICA. Niente conferma voce per
voce, niente schermate di conferma di massa (proposta dal validatore e
rifiutata). Nel 99% dei casi l'allergene o è in etichetta o è ovvio, e
l'assistente ha più possibilità di individuarlo correttamente di Alessio.
* 24/08 — Il gestionale distingue l'ORIGINE di ogni allergene: letto in etichetta
/ ricavato da una fonte consultata (che va NOMINATA) / dedotto. Serve al
cameriere quando un cliente chiede: su un dedotto mostra gli ingredienti invece
di garantire.
* 25/08 — ⚠️ GLI ALLERGENI DEDOTTI SONO DA CONSIDERARSI CONFERMATI. L'origine
serve a informare il cameriere, NON a bloccare niente. Un prodotto con
allergene dedotto NON resta «da verificare» e NON esce dal menu stampato. La
regola opposta è stata introdotta da Code il 25/08 senza mandato e va rimossa.
* 24/08 — Un portale ufficiale ingrediente→allergeni NON esiste: l'Allegato II
del Reg. UE 1169/2011 elenca i 14 allergeni da dichiarare, non quali prodotti
li contengono. Non cercarlo.
* 24/08 — Le tracce da contaminazione negli stabilimenti dei produttori, se NON
dichiarate in etichetta, sono fuori dalla responsabilità di Alessio: si coprono
con la dicitura generale sul menu. Non inventare un campo per quelle.
* 25/08 — Le AVVERTENZE DEL PRODUTTORE dichiarate in etichetta («può contenere
tracce di senape») NON vanno fra gli allergeni ma vanno lasciate come NOTA sul
prodotto. La voce del 24/08 riguardava le tracce non dichiarate.
* 25/08 — Quando Alessio tocca a mano gli allergeni di un prodotto, il
gestionale scrive DA SÉ che li ha verificati lui: è la verità ed è la fonte più
affidabile. Chiude la contraddizione fra ciò che legge la sala e ciò che fa il
menu.
* 25/08 — Il caso «nessuno l'ha mai guardato» sarà coperto dal sorvegliante
notturno, che integra il dato se può o lo porta all'attenzione di Alessio il
giorno dopo. ⚠️ FINCHÉ IL SORVEGLIANTE NON ESISTE quel caso però esiste: serve
un comportamento provvisorio DICHIARATO, non un silenzio.
* 24/08 — ALLERGENI AL TAVOLO: per ogni allergene di una ricetta si dichiara se è
ELIMINABILE, CON COSA si sostituisce e QUANTO COSTA IN PIÙ. In comanda gli
eliminabili sono premibili, i non eliminabili si vedono spenti. La sostituzione
arriva in cucina, il magazzino scarica l'ingrediente sostituito, il costo
aggiuntivo va sul conto lasciando pulito il food cost del piatto in carta. Gli
ingredienti sostitutivi devono esistere in magazzino.
* 25/08 — Al tavolo le risposte sono TRE, non due: si può, non si può, e «non
l'ha ancora guardato nessuno».
* 27/08 — Gli allergeni assegnati dall'assistente sono **ATTENDIBILI e non
bloccano niente**. Conferma della voce del 24/08 e del 25/08.
* 27/08 — In comanda si vede **l'allergene e basta**, con gli eliminabili
premibili. I dettagli — da quale pezzo arriva — stanno nella RICETTA.
* 27/08 — Nella ricetta si vede **la catena**: allergene → prodotto → dentro
quale preparazione, più la ragione quando l'assistente ha dedotto. ⚠️ La
postilla («l'uovo serve da coagulante») è sapere di Alessio, non del
gestionale: non si inventa.
* 27/08 — Dalla schermata delle schede prodotto **i prodotti si aprono**, per
sistemare a mano ciò che manca.
* 27/08 — L'assistente **continua a compilare tutto ciò che può dedurre**.

## Come si gira nel gestionale

* 27/08 — Il gesto principale di una schermata sta **dove arriva il pollice**:
in basso, sul lato della mano che tiene il telefono. Vale per «Fotografa»,
«Premi e parla», e ogni schermata dove l'azione è una sola e si fa in piedi.
✅ **FATTO il 27/08 sulle due schermate nominate**, e le due regole **stanno
insieme**: misurato a 375 punti, la barra in basso è larga quanto la pagina
(sbordo **zero**, nessuno scorrimento laterale) e non copre niente, perché
tiene nel flusso uno spaziatore della propria altezza. Sul computer torna
dov'era. ⚠️ Nessun'altra schermata ha **un'azione sola**: delle sette col
gesto principale, cinque ne hanno molte. Quali altre contino è una domanda
per Alessio, perché il criterio è suo.
* 27/08 — Da ogni modulo si deve poter **tornare alla schermata iniziale**.

## Ricettario e menu

* 27/08 — Nella scheda ricetta lo **stato si legge nell'etichetta**, non solo
dal colore di una pillola fra quattro: a 375 punti i quattro stati vanno su due
righe e «Pronta per la carta» finisce sopra quello vero.
* 27/08 — Il **conteggio «(5/4)» si toglie**, e con lui la riga «Struttura
4-4-4-2»: misurato, quel limite era un numero fisso nel codice e un predefinito
del database che nessuna schermata permette di cambiare. Quanti piatti ci sono
resta scritto — è un fatto; sparisce il paragone con un limite che nessuno ha
deciso.
* 27/08 — La tabella dei piatti di un menu **sul telefono diventa un elenco**,
un piatto per riquadro coi suoi numeri sotto. Non basta stringere il campo
prezzo: sei colonne di numeri su uno schermo verticale non ci stanno comunque,
e a marzo i piatti saranno di più.
* 27/08 — Lo **storico del costo si toglie** dalla scheda ricetta: non serve.
Le righe si leggevano al contrario (l'importo era il totale del piatto dopo
l'aggiunta, non il costo dell'ingrediente aggiunto), ma la decisione è
toglierlo, non riscriverlo.

## MEMO (l'assistente)

* 27/08 — **L'assistente si chiama MEMO.** «Fotografa» → **MEMO foto**,
«Parla e basta» → **MEMO voce**, «Assistente AI» → **MEMO**.
* 27/08 — ⚠️ **I due pulsanti restano «Fotografa» e «Premi e parla»**: sono il
gesto, non il nome. Il titolo dice dove sei, il pulsante dice cosa fare.
* 27/08 — ⚠️ **Nelle risposte dopo che ha parlato o fotografato il nome NON
va messo** — «non ho capito a quale cosa ti riferisci», la fascia del
microfono, i motivi delle righe in sospeso. Lì il nome sposterebbe la colpa su
un personaggio invece di dire cosa fare.
* 27/08 — Il modulo MEMO **non risulta più «non sviluppato»**: le sue due
porte sono MEMO foto e MEMO voce, già in cima al menu, e la voce non si ripete
una terza volta nell'elenco dei moduli. ⚠️ Gli altri due placeholder —
Ricerca Ricorrente e Monitoraggio Social — **continuano a dirlo, ed è vero**:
misurato, non hanno nessuna schermata.
* 27/08 — Restano com'erano anche «Quanto sta costando», «9 foto lette» e la
riga del tetto. E il **sorvegliante notturno non si battezza**: non esiste
ancora.
* 04/09 — **Tutte le caselle Borgo 58 confluiscono nel gestionale fin dal primo
  collegamento**, in una posta unica ma distinguibile per casella. **MEMO legge
  soltanto le mail selezionate da Alessio, una per una**: le altre restano
  consultabili nel gestionale ma non vengono analizzate dal modello. Non ci
  sono cartelle, etichette o regole che affidino molte mail a MEMO insieme.
  Il gesto per escludere una mail è «Ignora»: non invia un rifiuto al mittente
  e non cancella la mail. La ragione è tenere fuori spam e posta inutile, così
  le letture restano utili e controllate.

## Assistente — foto

* 26/08 — La schermata del tetto di spesa **mostra chi l'ha toccato e quando**.
⚠️ E il valore che c'era prima **non viene attribuito a nessuno**: l'ha scritto
una migrazione, non una persona, e la riga lo dice in parole invece di lasciare
un vuoto. *Un campo vuoto onesto vale più di un nome plausibile.*
* 26/08 — **60 comandi vocali all'ora**, confermato: si lascia com'è e si
riguarda dopo qualche giorno d'uso vero.
* 26/08 — Le **14 ricette senza ingredienti nel gestionale vero sono normali e
non si toccano**: là dentro ci sono anche zero prodotti e zero fornitori, e la
separazione fra prodotto e ingrediente riscriverà quella parte. Riempirle
adesso sarebbe lavoro doppio.
* 25/08 — Si spezza in TRE mandati: motore unico + etichetta di prodotto; poi
bolle del fornitore; poi fatture. L'assistente interpreta bene qualunque foto,
ma il gestionale ha tre destinazioni con tre modi diversi di sbagliare.
* 25/08 — L'assistente sta SIA nelle schermate precise (contesto noto: non chiede
dove mettere il dato) SIA in Dashboard in modo generico (contesto ignoto:
capisce da sé cosa guarda).
* 25/08 — Se è SICURO di cosa ha fotografato PROCEDE senza chiedere; se NON è
sicuro CHIEDE. Alessio ritiene improbabile che sbagli e in ogni caso annulla e
ricomincia. SUPERA la decisione del 24/08 «ogni cosa che l'assistente fa
richiede la sua conferma».
* 25/08 — La scheda si vede PRIMA di salvare. Non salva e poi si corregge.
* 25/08 — Ogni campo ricorda chi l'ha messo (assistente o Alessio): una marcatura
per campo, NON un registro delle modifiche.
* 25/08 — La foto si butta alla CONFERMA della scheda, non appena letta: se un
campo non torna, Alessio deve poter riguardare l'etichetta.
* 25/08 — Senza rete o con l'API giù si fa la stessa cosa a mano, senza avvisi
drammatici. In cucina la rete cade e il lavoro non si ferma.
* 25/08 — Tetto di spesa mensile: BLOCCA al 100%, sbloccabile da Alessio, con
avviso quando ci si avvicina. Il tetto lo imposta lui, non va scritto nel
codice.
* 25/08 — Per ora l'assistente lo usa SOLO ALESSIO, non il personale.
* 25/08 — Prima prova vera fatta col telefono su un'etichetta di maionese: letta
perfettamente, scheda compilata.
* 25/08 — L'assistente deve dedurre il NOME PER ESTESO da una sigla di scontrino
(«MAION SG 500» → maionese) e metterlo in un campo apposito, per ritrovare il
prodotto.
* 25/08 — SPESA MULTI-FOTO: si scatta un insieme di foto — il documento
(scontrino o bolla), le etichette dei prodotti, le foto degli sfusi — e
l'assistente INCROCIA i dati. Per gli etichettati il prezzo lo trova sul
documento; per gli sfusi ci trova anche la descrizione. Foto in QUALUNQUE
ORDINE. Il documento NON è obbligatorio: senza, Alessio inserisce a mano i dati
mancanti. Sugli abbinamenti l'assistente chiede SOLO su quelli di cui non è
sicuro.
* 24/08 — RACCOLTA PROPRIA: la foto compila solo i dati di contorno (data, luogo,
chi ha raccolto, lotto). La SPECIE si sceglie a mano da un elenco: non la
riconosce l'assistente.
* 23/08 — RICEVIMENTO MERCI: l'assistente legge la foto della bolla e compila le
voci. Imballaggio integro e conformità restano PRECONFERMATI; la TEMPERATURA
resta VUOTA e si scrive solo quando la si misura, perché il registro va
all'ASP.
* 23/08 — La temperatura di ricevimento indovinata e quella misurata sono DUE
DATI DIVERSI. L'assistente può sapere solo quale dovrebbe essere.

## Assistente — voce

* 25/08 — **SUPERATA DAI FATTI il 26/08** — *«Una Scorciatoia iOS registra e
manda l'AUDIO direttamente al gestionale»*. ⚠️ **Non è stata cambiata idea:
quando è stata presa, la Scorciatoia non esisteva ancora.** Costruendola si è
visto che il telefono **trascrive da sé** (l'azione «Detta testo» di iOS), e
che nessun pezzo di questo gestionale sa ascoltare un file audio — servirebbe
un secondo servizio e un secondo conto da pagare. Vedi la voce qui sotto, che
è quella in vigore.
* 26/08 — LA SCORCIATOIA MANDA IL **TESTO**, non l'audio: trascrive sul
telefono e spedisce parole già scritte. ⚠️ Il resto della decisione del 25/08
vale intero e non è toccato: **non si passa dai Memo Vocali**, l'innesco è
l'**Apple Watch**, e il gestionale deve solo saper ricevere. ⚠️ E ne discende
una proprietà, non una promessa: **l'audio non lascia mai il dispositivo**, e
non c'è nessuna registrazione da conservare né da cancellare.
* 25/08 — Scartati: il pulsante Azione dell'iPhone (sta sul telefono, che andrebbe
comunque preso in mano) e il Flic 2, non acquistato.
* 24/08 — Il microfono si preme per ACCENDERE l'ascolto e si ripreme per
SPEGNERLO. Non si tiene premuto mentre si parla. Serve un segno bene visibile
che sta ascoltando. SUPERA la decisione precedente del push-to-talk.
* 25/08 — La dettatura dell'Agenda NON si apre come mandato a sé: è lo stesso
pezzo di voce dell'assistente.
* 25/08 — Si preme per ACCENDERE e si ripreme per SPEGNERE, mai tenere premuto.
Serve un segno visibile che sta ascoltando.
* 25/08 — Si detta una FILZA in una volta sola, non un prodotto alla volta.
* 25/08 — Il riscontro arriva ALLA FINE: elenco di ciò che ha fatto se era
sicuro, azioni da confermare se non lo era.
* 25/08 — MAGLIA LARGA: se capisce cosa fare lo fa; se non capisce lascia una
nota in Dashboard con quello che ha detto, senza inventare.
* 25/08 — Criterio salva-da-sé / passa-dall'occhio: MISURA contro CREAZIONE.
Salva da sé ciò che è una misura già presa da Alessio e che, se sbagliata, si
corregge rifacendo il gesto (giacenza, temperatura, promemoria, pulizia, lista
della spesa, merce buttata). Passa dai suoi occhi ciò che CREA una cosa nuova o
tocca i soldi (ricetta, prodotto nuovo, carico merce, movimento di cassa),
perché lì l'errore non si vede rifacendo il gesto: si vede fra tre mesi in un
food cost storto.
* 25/08 — Le temperature si scrivono solo se dice anche QUALE frigo. Mai
indovinare: quel registro va all'ASP.
* 25/08 — Niente scade da solo: quello che non conferma resta in attesa e
glielo si ricorda il giorno dopo.
* 25/08 — Il punto che riceve l'audio va protetto con una CHIAVE dal primo
giorno.
* 26/08 — Quando non trova il prodotto nominato mette QUELLA RIGA da parte e la
chiede alla fine: le altre della stessa filza si salvano lo stesso. La domanda
dev'essere UNA SOLA, come per la foto.

* 27/08 — **Le quattro cose che il gestionale propone a voce e non sapeva fare
si costruiscono**, e restano tutte dietro la conferma: il criterio del 25/08
(misura contro creazione) era metà costruito.
* 27/08 — **Il doppio invio su una cosa che tocca i soldi non si rende
improbabile: si rende impossibile**, anche premendo dieci volte, anche se la
risposta tarda. Un promemoria doppio si cancella; trenta euro registrati due
volte si scoprono fra tre mesi quando la cassa non torna.
* 27/08 — **La causale di un movimento dettato resta FACOLTATIVA**: «ho pagato
trenta euro al fornitore» non ne contiene nessuna, ed è il modo normale di
dirlo. Il difetto peggiore è dimenticare l'uscita, non classificarla dopo.
* 27/08 — Le istruzioni della Scorciatoia dicono **a quale gestionale**
appartiene la chiave che si sta creando, con le parole e non col codice
dell'indirizzo. Una chiave creata sulla prova non apre il locale vero, e
viceversa — e il rifiuto («Questa chiave non vale») sembra una chiave copiata
male. Alessio ci ha perso una notte.
* 27/08 — Il **fornitore non si inventa**, come il frigo. Ma non ferma niente:
una consegna senza fornitore è vera, un fornitore sbagliato no.

* 27/08 — **La lista della spesa è LIBERA**: non accoppia mai col magazzino,
è un elenco di cosa prendere. L'abbinamento si fa dopo, con la foto del
documento quando la merce arriva davvero in cucina. ⚠️ Non «cerca ma non
bloccare»: **non cerca affatto**.
* 27/08 — **Ogni cosa rimasta in sospeso deve avere DUE uscite**: dirla a voce,
oppure un collegamento alla schermata giusta **coi campi noti già compilati**,
dove lui aggiunge solo il pezzo che manca. *«Se ti dico segna trenta euro
pagati al fornitore, mi aspetto che un collegamento mi porti dove si segnano
le spese, coi campi noti già compilati.»* ✅ **COSTRUITO il 27/08**: dieci
schermate su undici tipi di comando (la nota non capita non ne ha una, perché
non si sa cosa volesse), lo stato **«fatta a mano»**, e il rifiuto che impedisce
di rifare col gestionale una cosa già fatta a mano — *la stessa spesa in cassa
due volte*.

## Caparra

* 27/08 — La caparra su un conto **scontato** segue la regola del conto
normale: copre quello che il cliente deve, il resto torna in contanti. Non una
terza regola.
* 27/08 — La caparra **più grande del conto** si restituisce in contanti; lo
stesso su un conto **omaggiato**, dove torna intera.
* 27/08 — Sui conti con caparra resta **un solo modo di pagamento**, ma il
gestionale dice **perché**.
* 27/08 — **La caparra trattenuta**: il cliente non si presenta, Alessio tiene
i soldi, e diventano una voce a sé ritrovabile separatamente dagli incassi del
servizio. ⚠️ Non genera nessun movimento: erano già in cassa.
* 27/08 — Le tabelle **non classificate** nel perimetro del registro delle
cancellazioni si **segnalano e basta**: le guarda lui una per una.
* 27/08 — I **numeri doppi dei rovesciamenti non si rinumerano**.
* 27/08 — Lo stato nuovo di una cosa detta e poi finita a mano si chiama
**«fatta a mano»**: né annullata (vuol dire «ho detto di no») né eseguita
(vuol dire «l'ha fatta il gestionale»).
* 27/08 — Il collegamento coi campi precompilati si fa **su tutte le schermate
insieme**, non una alla volta: farne una sola ricrea l'incoerenza appena tolta
dalla lista della spesa.
* 27/08 — Le nove schermate della via d'uscita a mano si provano **in due**:
Code una per una con le mani, Alessio col telefono man mano che le incontra.
Sue parole: *«lui può accorgersi di alcune cose, io di altre»*.
* 27/08 — L'ordine dei pezzi che restano del mandato: **prima la pagina che si
ricarica**, poi il pollice, poi MEMO. Il motivo è che passando fra il
gestionale e un'altra app si perde il punto in cui si era — *«è
fastidiosissimo»* — mentre MEMO è un cambio di parole e può aspettare.

## Sorvegliante notturno

* 25/08 — Lavorerà solo DOPO l'inaugurazione: non è urgente, e prima viene ciò
che va collaudato.
* 25/08 — Può SIA correggere da sé SIA segnalare.
* 25/08 — DUE FASI: all'inizio un controllo approfondito, anche con più agenti,
per verificare che tutto torni — «buttiamo sangue da quasi un mese e non vorrei
scoprire dopo un anno che non lavora come dovrebbe». Dopo un rodaggio accurato,
un controllo più soft.

## Prodotti, ingredienti e prezzi

* 27/08 — Dalla schermata degli Ingredienti le **categorie non si possono
aggiungere né modificare**, e serve poterlo fare **MENTRE si inserisce un
prodotto**: se manca la categoria giusta, oggi ci si ferma. ✅ **FATTO il
27/08**, e la misura che lo motiva: **20 prodotti su 133 stavano in «altro»**
(15,0%). ⚠️ Il lavoro non era il pulsante: `ingredient_category` era un **enum
di 15 valori**, e un enum non si allunga da una schermata. Ora è una tabella,
e la categoria si aggiunge da sotto il campo mentre si compila la scheda.
* 27/08 — ⚠️ **Se le categorie diventano modificabili, MEMO deve riceverle
dall'elenco VERO**, altrimenti continua a proporre le vecchie e sbaglia senza
dirlo. ✅ **FATTO**: gli elenchi arrivano dal database in tutte e quattro le
funzioni online. Misurato: vivevano scritti a mano in **quattro posti**, e uno
dei quattro non li proponeva — li **validava**, sostituendo con «altro»
qualunque categoria nuova.
* 27/08 — Una categoria **spenta resta legale** per gli ingredienti che la
portano, ma **non si propone più** in nessun elenco. *Legale e proponibile
sono due cose diverse.*
* 17/08 — 🔴 **UN REGALO NON DEVE FAR SCENDERE A ZERO IL PREZZO
DELL'INGREDIENTE.** Il *lotto* costa zero — ed è vero — ma il prezzo
dell'ingrediente e il suo storico non si toccano, altrimenti il food cost di
ogni ricetta che lo usa risulta più basso del vero, ed è da lì che Alessio
decide i prezzi del menu. *Il regalo vale zero per quella volta, non per
sempre.* ⚠️ **Recuperata qui il 27/08**: viveva solo nel mandato del 17/08 e in
`CLAUDE.md`, e il 27/08 il riflesso del prezzo l'ha contraddetta — a fermarlo è
stata una prova scritta quel giorno, non una rilettura. Vale anche per la
raccolta propria: il criterio non è «è un regalo», è che **un costo di zero non
è una misura del valore di quell'ingrediente**.
* 🔴 29/08 — **I NON ALIMENTARI HANNO UNA SEZIONE SEPARATA**, e non un
filtro nella stessa schermata (scelta esplicita fra due). ⚠️ **Non è un
secondo magazzino**: carta forno, detersivi e guanti hanno comunque prezzo,
fornitore, giacenza, entrano nella lista della spesa e sono costi che
finiscono nella proiezione fiscale. Quello che gli si toglie è il **vestito
da ingrediente** — allergeni, stagionalità, temperatura attesa alla
consegna — e la possibilità di finire in una ricetta. Serve una scheda più
corta per la stessa merce, non un impianto nuovo.
* 🔴 29/08 — **DODICI MESI ACCESI SONO «TUTTO L'ANNO»**, e vale nei due
versi e per tutte e due le mani (la sua e quella di MEMO): dodici mesi
diventano «tutto l'anno», e togliendo un mese da «tutto l'anno» restano
undici mesi accesi. ⚠️ A schermo i due casi si vedono uguali, nel database
no — e il giorno che si vorrà sapere cosa è davvero stagionale, dodici mesi
accesi uno per uno non si distinguono da un prodotto disponibile tutto
l'anno.
* 25/08 — Il gestionale VERRÀ RESETTATO prima dell'uso vero: i dati che entrano
dopo sono tutti reali. Nessuna conversione da fare sui dati di oggi.
* 25/08 — Nell'uso vero si caricano PRIMA le ricette con i loro ingredienti, POI
i prodotti acquistati per cucinare.
* 25/08 — Separare il PRODOTTO caricato in magazzino (marca, formato, prezzo,
data, descrizione propria) dall'INGREDIENTE generico del ricettario, che resta
UNO SOLO e tiene dentro le versioni comprate nel tempo. Non dieci «olio di
oliva» fra gli ingredienti.
* 25/08 — La GIACENZA segue l'INGREDIENTE, non le versioni: altrimenti
l'allineamento manuale delle giacenze diventa molto più lungo.
* 25/08 — Scende la versione più vecchia ancora buona, senza chiedere.
* 25/08 — Se l'ingrediente generico non esiste, l'assistente lo PROPONE e Alessio
conferma. Vale anche a regime, non solo all'inizio: può comprare un ingrediente
per una ricetta che gli è venuta in mente e non è ancora nel sistema.
* 25/08 — L'assistente decide da sé se un prodotto si accorpa a un ingrediente
esistente o merita una posizione sua (l'aceto commerciale e quello di nicchia
da 50 € non stanno insieme). Vale la regola generale: registra solo ciò di cui
è sicuro, il resto passa dal vaglio di Alessio.
* 25/08 — SERVONO ENTRAMBI: il food cost del piatto si calcola sul prezzo
dell'ULTIMA versione entrata in magazzino; la MEDIA e il TREND servono a vedere
come cambiano le cose nel tempo e vanno mostrati in TUTTE le sezioni —
ingredienti, preparazioni, piatti — più una schermata generale sull'andamento
complessivo.
* 25/08 — Il costo di un piatto si muove da solo quando cambia il prezzo; il
PREZZO DI VENDITA no, lo ritocca Alessio vedendo il margine assottigliarsi.
* 25/08 — **Il campo % SCARTO STANDARD RESTA.** Serve per l'ingrediente che va
solo pulito senza altre lavorazioni, quindi senza una preparazione da cui
ricavare la resa. ✅ **CONFERMATA da Alessio il 22/09/2026** contro una mia
proposta che lo toglieva: il caso del carciofo è vero, e senza quel campo lo
stesso numero andrebbe riscritto da zero su ogni ricetta che usa il prodotto.
* 🔴 **22/09/2026 — MA IL CAMPO PRECOMPILA, NON EREDITA**, ed è la forma che
alla voce qui sopra mancava. Il valore standard è **facoltativo** e serve
**solo a precompilare una volta** lordo e netto quando **nasce** una riga di
ricetta; dopo, la riga è **autonoma e autorevole**.
  * ⚠️ **Prima non precompilava niente: si sostituiva al volo a ogni calcolo**
    (`coalesce(riga, prodotto, 0)` in cinque punti). Conseguenza misurata:
    cambiando il numero sulla scheda del prodotto **si spostava il food cost
    di ogni ricetta che lo usa**, comprese quelle scritte mesi prima da chi
    quel numero non l'aveva scelto. *Un valore che continua a valere per
    righe già scritte non è un valore standard: è una decisione presa al
    posto di chi le ha scritte.*
  * ⚠️ **Si scrive e si legge come RESA** — «da 1 kg ne restano 300 g» —
    perché una resa si capisce e uno scarto del 275% no. Sotto, nel
    database, resta lo scarto: è la forma che i cinque calcoli usano da
    sempre.
  * ⚠️ **Vuoto non è zero**: vuoto vuol dire che per quel prodotto non lo sa
    ancora nessuno, e allora la riga nuova non viene precompilata.
  * 🔴 **E il limite «sotto 100» è stato TOLTO**: veniva da una formula
    sbagliata scritta il 24/08, e **rifiutava un caso vero** — un sugo di
    cozze (1,5 kg → 400 g) ha uno scarto del 275%. Resta la sola regola
    vera: non può essere negativo.
  * Rovesciamento n. 95 in [`decisioni_rovesciate.md`](decisioni_rovesciate.md).
* 23/08 — La percentuale di scarto non sostituisce la resa vera, che emerge dalla
PREPARAZIONE annessa all'ingrediente: lo stesso ingrediente ha rese diverse in
preparazioni diverse.
* 25/08 — SHELF LIFE e SCADENZA sono due dati DIVERSI: la scadenza è del prodotto
ancora confezionato e la stampa il produttore; la shelf life è quanto dura una
volta APERTO. Non confonderli.
* 25/08 — ~~La shelf life la deduce e compila l'assistente, MARCATA come dedotta
e con la fonte nominata.~~ **SUPERATA il 27/08** — vedi la voce qui sotto.
* 25/08 — ~~La shelf life di una PREPARAZIONE si calcola da variabili interne
(abbattimento, sottovuoto, cottura a bassa temperatura).~~ **SUPERATA il
27/08**: la scrive Alessio, non la calcola nessuno.
* 🔴 **27/08 — LA SHELF LIFE CAMBIA CASA.** Supera le due voci qui sopra, e sono
tre cose in una:
  1. **Via la shelf life dai prodotti COMPRATI.** Alessio la giudica
     ingestibile e non la vuole né compilata a mano né dedotta da MEMO.
  2. **Esiste SOLO per le preparazioni fatte in azienda**, e la inserisce lui.
     MEMO non deve dedurla.
  3. **La DURATA si scrive una volta sola sulla RICETTA** («questo ragù dura 5
     giorni») e **ogni produzione registrata calcola da sé la propria
     scadenza**. Ha scelto questa strada e non «la data a mano su ogni
     produzione», perché vuole scriverla una volta e ritrovarsela pronta
     quando etichetta i barattoli.
  ⚠️ **Resta in piedi**: la SCADENZA stampata sulla confezione di un prodotto
  comprato, che MEMO continua a leggere dall'etichetta, e lo scadenziario che
  ci lavora sopra.
  ⚠️ **Muore, e Alessio l'ha accettato espressamente**: l'avviso «prodotto
  aperto e fermo da troppo» sui prodotti comprati. Senza una durata nessuno
  può dire cosa sia «troppo».
  *(Applicata il 28/08 — migrazioni `20260828000003`→`…006`.)*
* 28/08 — **Senza la durata, il preavviso di scadenza ripiega sul valore PIÙ
PRUDENTE, mai sul più corto.** Gli era stato proposto di sistemare a mano i
prodotti colpiti: ha rifiutato e ha chiesto la correzione del telaio.
⚠️ **La ragione è che i due errori non costano uguale**: un preavviso troppo
lungo su un prodotto fresco è un fastidio, uno troppo corto su un prodotto che
dura mesi è merce buttata — quando compare è già tardi. Quindi il ripiego non
sta in mezzo, sta dalla parte che costa meno sbagliare.
⚠️ **Il numero scritto a mano da lui vince sempre, anche se è corto**: la
prudenza è il ripiego di chi non sa, non un tetto imposto a chi sa.
Misurato sul progetto di prova: 133 prodotti su 133 ripiegavano, **18** in
frigo ricevevano due giorni (fra cui burro, caciocavallo e crema di
pistacchio). Dopo: 18 si allungano, 115 invariati, **zero si accorciano**.
*(Migrazione `20260828000008` — **in produzione**, verificato il 30/08/2026.)*

## Magazzino e scarico

* 🔴 29/08 — **«APERTO AL PUBBLICO» E «SI LAVORA IN CUCINA» SONO DUE COSE
DISTINTE**, con due interruttori separati per ogni giorno. La ragione è sua:
*il giorno di chiusura è spesso proprio quello delle preparazioni lunghe.*
Se per un giorno coincidono si spuntano tutti e due, ma il gestionale deve
poterli tenere distinti. ⚠️ **Le sette caselle NON nascono con un valore
comodo**: dove il locale è aperto si riempiono da sé (se si serve, si
cucina — non è un'ipotesi), dove è chiuso restano **vuote** e decide lui. In
produzione la casella da compilare è **una sola, il lunedì**.
* 29/08 — **Le tre risposte si mostrano con tre pulsanti, non con una
spunta**: con una spunta «non l'ho ancora deciso» sparirebbe dentro il «no».
Vale per il lavoro in cucina e per il regime di esonero dei fornitori.
* 🔴 29/08 — **LA SOGLIA SUGLI SCARTI MINIMI È IN PERCENTUALE, non in peso**:
sotto l'1% della dose prevista non si segnala niente. La ragione è sua:
*venti grammi di pinoli sono rumore, venti di zafferano sono un mese di
scorta.* ⚠️ **Senza la dose prevista si segnala lo stesso**: tacere perché
non si sa quanto pesa sarebbe nascondere.
* 29/08 — **Nell'Allineamento sparisce «in esaurimento»** da ogni riga
(richiesta esplicita). Chi guarda quella schermata sta contando quello che ha
davanti, non decidendo cosa ordinare: quella decisione si prende dalla Lista
della spesa. ⚠️ Il dato non è stato tolto, solo il segno a schermo.
* 29/08 — **Il numero che il gestionale propone si arrotonda**: due decimali
per chili e litri, interi per pezzi e mazzi — un mezzo mazzo non esiste.
Si arrotonda solo ciò che si **propone**, mai ciò che si registra.
* 29/08 — **«Fermi da troppo» esce dal menu del Magazzino** perché mostrava
gli stessi identici lotti delle Scadenze. ⚠️ **Non è cancellata**: resta
l'unica strada per «abbattuto» e «reso al fornitore», e ci si arriva dal
pulsante «Altre risposte…». Il taglio «da quanto è ferma» è diventato un
ordinamento dentro le Scadenze.
* 29/08 — **Le fatture si guardano una lista per volta** (da pagare /
pagate), col conto sull'etichetta, e l'ordine parte dalla **scadenza**.
* 29/08 — **Il credito di un fornitore si dice dentro la fattura**, non in un
riquadro in cima, e dice che **si consuma tutto alla prima fattura che
paghi**. Alessio ha scartato «mostrarlo solo sulla più vecchia».
* 29/08 — **Il fornitore può essere segnato «in regime di esonero»**, e allora
il gestionale avvisa che l'autofattura la deve emettere lui. ⚠️ Non la
emette: quella passa da Fatture in Cloud. E l'avviso **tace finché nessuno ha
risposto** — un avviso che compare nel dubbio si impara a ignorare.

* 🔴 29/08 — **LE PRODUZIONI HANNO UNA LISTA DELLE COSE DA FARE.** Accanto a
ogni preparazione un pulsante che la aggiunge al volo. Le regole sono sue:
la stessa cosa aggiunta due volte **non si duplica** (il gestionale dice che
c'è già); una voce **si toglie da sola** quando si registra la preparazione,
e fino ad allora si vede **da quanti giorni** è lì; se manca un ingrediente
c'è un'**avvertenza cliccabile, NON un blocco**; l'ingrediente **non** si
aggiunge alla spesa automaticamente — decide lui. Si modifica anche a voce,
e lì **non serve conferma parlata**: se sbaglia si cancella una riga.
* 🔴 29/08 — **UNA PREPARAZIONE PUÒ ESSERE RESA RICORRENTE**, e segue i
giorni in cui **si lavora in cucina** — non quelli di apertura al pubblico.
⚠️ Un ricorrente **non si duplica**: se la voce precedente è ancora in
lista, non se ne aggiunge un'altra.
* 29/08 — Nelle Produzioni l'elenco delle preparazioni è **cliccabile con la
ricerca, in ordine ALFABETICO**: gli era stato proposto «le più frequenti in
cima» e ha preferito l'alfabetico. Dentro ogni voce lo **storico** — quante
volte, quanto è costata, la resa — così mentre registra vede il paragone.
* 29/08 — La schermata delle Produzioni resta **separata** dal Magazzino: le
altre rispondono a «cosa ho in casa», questa a «ho appena finito di
cucinare».
* 14/08 — Una preparazione con lotti NON si esplode in ingredienti: si CONSUMA
come preparazione.
* 19/08 — I mezzi di pagamento della lista della spesa tornano UNO SOLO,
insieme a quelli delle fatture (assegno compreso). ⚠️ Recuperata il 26/08 dai
rovesciamenti. ⚠️ E poi SUPERATA in parte dal mandato del 17/08 «la lista non
scrive uscite»: la casella «come hai pagato» va tolta dalla lista, perché lì
il mezzo è decorativo.
* 23/08 — Quando una riga non può scendere, SCENDE QUELLO CHE SI PUÒ e viene
detto cosa manca. Non si respinge tutto il conto.
* 23/08 — Le spezie a pizzico si possono trascurare. MA per VANIGLIA e ZAFFERANO
il costo va incluso: il criterio non è la categoria «spezia», è il VALORE.
* ~~23/08 — Il vino non compare nell'elenco degli scarichi mancati.~~
**SUPERATA IN PARTE il 30/08** — la riga vecchia resta perche' la ragione di
allora vale ancora per meta' (rovesciamento n. 73).
* 🔴 **30/08 — LE BEVANDE COLLEGATE A UN PRODOTTO ENTRANO NELL'ELENCO DEGLI
SCARICHI MANCATI COME TUTTO IL RESTO; QUELLE NON COLLEGATE RESTANO FUORI.**
  ⚠️ **E' cambiato il mondo, non l'opinione**: dal 30/08 il magazzino segue le
  bevande. Una bottiglia collegata a un prodotto che non c'e' **e'** un buco
  del magazzino, identico a quello del baccala'.
  ⚠️ **Per le non collegate la ragione del 23/08 vale intera, ed e' il prezzo
  che accettiamo**: li' non c'e' nessun prodotto da far scendere, e una riga a
  ogni conto direbbe ogni sera la stessa cosa — erano **1.840 righe tutte
  uguali** che seppellivano le venti che contano. Si dichiara **nella carta**,
  una volta sola.
  ✅ **Misurato il 30/08 dentro una transazione annullata**: la voce collegata
  senza giacenza produce **1** riga di anomalia col nome del prodotto, quella
  non collegata **0**, e dopo l'annullamento non e' rimasto niente.
  ⚠️ **Il codice era gia' cosi' dalla migrazione `20260830000002`**: a restare
  indietro era la frase qui sopra.
* 23/08 — Per i prodotti di valore si usa l'unità GRAMMI, non la confezione: le
bustine legano al formato del fornitore.
* 23/08 — AVVISO SUL PRODOTTO FERMO: un solo avviso con risposte predeterminate —
consumato, trasformato, buttato, abbattuto. A «trasformato» serve un selettore
di quantità, e trasformato NON scala l'ingrediente dal magazzino: verrà scalato
quando si registra la preparazione che lo include, altrimenti si scala due
volte.
* 23/08 — Serve un supporto alla SPESA SPICCIOLA senza fornitore (roba da
supermercato), come elenco diviso per categorie che si cancella al tocco quando
l'articolo va nel carrello.

## Proiezione

* 24/08 — SEI LINEE in TRE FORME: a coperto SALA, LUNCH, CHEF TABLE e LOUNGE
APERICENA; a forfait gli EVENTI; a pezzo i BARATTOLI TRASFORMATI. Chef table e
barattoli non partono subito e devono poter restare a zero senza sporcare il
pareggio. Personale e costi fissi restano comuni. Il pareggio si calcola sul
totale in euro. SUPERA la decisione del 23/08 delle due sole linee fisse
(lunch + eventi).
* 25/08 — Le linee accessorie vanno ELENCATE nel dettaglio della previsione: i
loro incassi entrano nei totali e devono vedersi.
* 25/08 — La «Previsione di partenza» congelata NON si tocca e non si riscrive.

## Sala e pianta

⚠️ **Queste voci sono state RECUPERATE il 26/08 da
[`decisioni_rovesciate.md`](decisioni_rovesciate.md)**, dove stavano
raccontate come rovesciamenti: un rovesciamento dice *cosa è cambiato*,
qui si scrive *cosa vale adesso*. Le sezioni del 14-21 agosto sono **24**,
e di quelle **20 erano decisioni di Alessio**: le altre quattro sono
correzioni tecniche che restano dove stanno (nn. 6, 20, 22 — e la 4 è
riportata qui per la sola parte che ha misurato lui). Il conteggio è un
pavimento: sono le voci che quel file racconta, e una sua decisione presa
altrove e mai rovesciata non è stata contata.

* 🔴 29/08 — **IN UN GIORNO DI CHIUSURA NON SI PRENOTA.** È certo e non
richiede nessun calcolo: le date chiuse non si possono scegliere dal modulo
pubblico. ⚠️ E vale **anche a interruttore spento**: l'interruttore governa
un calcolo (gli orari), una chiusura è un fatto che ha scritto lui.
* 🔴 29/08 — **LE PRENOTAZIONI GIÀ PRESE IN UN GIORNO POI CHIUSO NON
SPARISCONO**: sono clienti da chiamare. In cima alla giornata si scrive che
il locale è chiuso, e le prenotazioni restano sotto. ⚠️ Farle sparire era la
strada ovvia ed è quella che ha escluso.
* 🔴 29/08 — **NIENTE BLOCCO SUGLI ORARI**, e ha scartato esplicitamente
l'idea di calcolare la rotazione dei tavoli: una richiesta per le 20 quando
c'è già qualcuno resta possibile — lui vede, chiama il cliente, spiega, e se
il cliente accetta prenota. Serve **solo un avviso** sulla richiesta.
⚠️ Non esiste nessuna durata del servizio in questo gestionale, e non si
costruisce.
* 14/08 — Una richiesta in attesa NON tiene occupato niente. Il tavolo lo dà
Alessio dalla pianta. (Il calcolo dei posti liberi è stato **rimosso**, non
spento: quella regola aveva senso solo finché quel conteggio esisteva.)
* 18/08 — Sul tavolo si legge QUANTI NE TIENE: quadrato 90×90 = 4, lungo
180×90 = 6. Accostandone due o più il numero si aggiorna con la regola *somma
meno due per ogni giunzione*. ⚠️ Il numero sta sul **formato**, non sulla
sagoma: la ragione è sua e non è la misura — *«i due da 180 sono di uno stile
diverso»* — quindi si accosta solo dentro lo stesso formato.
* 18/08 — Nella sagoma entra una seconda riga: **il numero dei coperti**, col
punto che segna «corretto a mano». È su quella cifra che si decide se
accettare una prenotazione.
* 18/08 — 🔴 LA SOGLIA DI 1,05 cm È UNA CONVENZIONE PRESA DA FUORI, non una
misura: provato con le mani, **a ~5,3 mm i quadrati si prendono bene**
(*«è proprio tutto perfetto»*). Da lì la pianta si disegna al 75% e ci sta
nello schermo del telefono.
* 18/08 — Il tavolo in RITARDO si **sbarra** con un tratteggio che passa sopra
il colore, invece di prendere un colore suo: così non cancella l'informazione
che copre.
* 18/08 — LE LEGENDE DEI COLORI SI TOLGONO del tutto. Rifiutata anche la via
di mezzo di nasconderle dietro un tocco. ⚠️ Da allora la precedenza dei colori
è scritta **solo nel codice**: il giorno che entrerà personale nuovo va
rimessa.
* 18/08 — «Chi ha corretto i coperti e quando» ESCE dalla schermata. Il
gestionale continua a **registrarlo**; sparisce solo la parte visibile. Resta
la ragione scritta a mano («uno contro il muro») e il numero calcolato accanto
a quello corretto. ⚠️ Il giorno degli accessi personali va rimesso a schermo.
* 18/08 — SUPERATA: *un tocco sulla sagoma apre sempre il riquadro del tavolo*.
Vedi la voce qui sotto, che la rovescia poche ore dopo averla provata.
* 18/08 — Su un tavolo **libero** il tocco porta DRITTO AI CAMPI della
prenotazione, saltando il riquadro: *«l'ideale sarebbe che si arrivasse
direttamente ai campi da compilare»*. Sul tavolo occupato il riquadro resta.
Regge perché la condizione si vede prima di toccare: bianco = libero,
colorato = c'è qualcuno.
* 18/08 — La riga che spiega perché in Comande la sala è girata si toglie da
TUTTE E DUE le schermate, anche dal computer dove resterebbe vera.
* 18/08 — Il sold out diventa un **interruttore piccolo** sulla riga della
data; la scomposizione dei posti sparisce e resta il numero grande; dei tavoli
spostati resta **un comando solo**, «rimetti tutti a posto».
* 18/08 — Sotto il numero dei posti la frase che ne dichiara il limite NON si
stampa più.
* 19/08 — LE SAGOME SI DISEGNANO PIÙ GRANDI DEL VERO — *«giusto 2 o 3 mm in
più»* — per poterle afferrare col dito. Rifiutate le tre strade che
conservavano la proporzione. ⚠️ L'ingrandimento vive solo nel disegno, il
bersaglio segue la sagoma disegnata, e fra due sagome separate resta sempre
una riga visibile.
* 19/08 — La CHEF TABLE si disegna sotto i divani, in orizzontale, dove nella
sala non è: in pianta accanto alla cucina gli dà fastidio, e la postazione è
una sola e inconfondibile. Solo il disegno: posizione vera nel database.
* 19/08 — Cucina e servizi sono VIETATI AI MOBILI: i tavoli vivono in una **L
capovolta**. Vale nel trascinamento e nel magnete.
* 21/08 — 🔴 QUELLO CHE SI VEDE DEVE ENTRARE IN LARGHEZZA. MAI SCORRIMENTO
LATERALE. Deciso guardando la schermata in scala reale su un tablet da 8
pollici: via le due colonne delle Comande, la pianta a tutta larghezza e il
menu sotto.
* 19/08 — In Comande LA SALA NON CAMBIA DA SOLA quando scatta la giornata
nuova: alle 5 compare una riga che lo dice, col gesto per passare, e il
passaggio lo fa lui. ⚠️ Recuperata il 26/08 dalle annotazioni di collaudo.
* 21/08 — Il foglio della cucina è un **TURNO**, non un invio: la chiave è
conto + turno. Nasce dal suo modo di far mangiare un tavolo — due antipasti e
una pasta insieme, poi i secondi, poi il dolce.

## Comande e sala

* 🔴 29/08 — **«NON LO SO» NON È «È DEL TURNO CENTRALE».** Quando una
  prenotazione cade fuori dagli orari del servizio, il tavolo non prende più
  il colore del turno di mezzo: prende un **rigato grigio** che dice che lì
  manca un'informazione. ⚠️ Misurato da Alessio due volte, e la seconda è
  quella che conta — coi servizi configurati bene, su una prenotazione delle
  **19:29** con apertura alle **20:00**. Non è un caso di collaudo:
  succederà a locale funzionante ogni volta che qualcuno prenota prima
  dell'apertura. ⚠️ E **non è una quarta fascia**: le fasce restano tre, e il
  segno si vede che non è una fascia invece di sembrarne una.
* 🔴 29/08 — **LA LEGENDA DEI COLORI TORNA**, sotto la pianta e dietro un
  tocco. Rovescia il n. 7 del 18/08, che le aveva tolte — e la ragione di
  allora non era sbagliata: *una spiegazione che il lettore ha già in testa è
  ingombro*. ⚠️ **Quello che è cambiato sono i segni, non il fastidio**: il
  18/08 erano tre fasce, oggi sono **otto**, e tre di questi sono nati dopo
  che le legende erano state tolte — cioè non sono mai stati scritti da
  nessuna parte. ⚠️ **Non sta sempre a schermo**, e lì la ragione del 18/08
  resta intera. Rovesciamento n. 66.

* 25/08 — Serve un FILTRO nelle Comande che divida chi cena da chi fa apericena,
per avere quanti coperti fa la sala e quanti l'area lunch — agganciabile alle
linee della Proiezione.
* 24/08 — Filtro unico «Beverage» accanto ad Antipasto/Primo/Secondo/Dolce,
mantenendo i sottogruppi dentro e SENZA fondere food cost e beverage cost.
* 24/08 — Un tasto per OGNI TURNO al posto di «Prossimo turno», così si torna a
modificare quello che il cliente ha preso al primo turno.
* 23/08 — Dalla chiusura conto spariscono «device» e «cliente». Al loro posto, in
Comande, si associa al tavolo il CLIENTE PAGANTE (che sia quello della
prenotazione o no).
* 22/08 — «Non si è presentato» è uno stato vero della prenotazione, distinto da
un conto dimenticato aperto.

## Scontrino fiscale

* 22/08 — LO SCONTRINO ESCE AUTOMATICO alla chiusura del conto, dal punto unico da
cui passano tutte le chiusure. La sala non si blocca mai: stampante muta =
conto chiuso lo stesso.
* 22/08 — Due casi NON stampano ed è voluto: l'annullamento e l'OMAGGIO (incassa
zero). Lo sconto invece stampa.
* 22/08 — Serve un GESTO DI RETTIFICA con cui Alessio comunica che lo scontrino
non è mai uscito.
* 22/08 — La rettifica la fa SOLO ALESSIO. La schermata resta in sala in sola
lettura. SUPERA la decisione del 20/08 «la può fare chiunque sia in sala». La
ragione di allora resta vera (chi vede il foglio bianco è il cameriere), ma ora
il gestionale scrive il dato da sé e la rettifica è l'unico punto in cui una
persona disfa a mano un dato fiscale registrato.

## Cassa, tesoreria, prestiti

* 19/08 — Gli otto valori predefiniti di data si TOLGONO tutti: *«togliamole
per ora»*. Le colonne restano obbligatorie, quindi chi scrive senza data
ottiene un errore invece di una data inventata. ⚠️ Recuperata il 26/08 dai
rovesciamenti.
* 🔴 29/08 — **UN PRESTITO ENTRA CON UNA CAUSALE DI SISTEMA SUA, e restituirlo
pure.** Attua la decisione del 20/08 (*un finanziamento non è un ricavo,
restituire il capitale non è un costo*), che finora era affidata a chi
compilava. ⚠️ **Misurato il difetto vero, ed era peggio di «senza causale»**:
la schermata sceglieva «la prima causale non di sistema», cioè una qualunque
decisa dall'ordine dell'elenco — un prestito risultava «Altro incasso» e una
restituzione «Altra uscita», che entra dritta fra i costi da classificare e
nel calcolo delle imposte. ⚠️ La causale **esce dalla firma** invece di
diventare obbligatoria: è sempre la stessa, e chiederla è offrire la
possibilità di sbagliarla.
* 29/08 — **Si restituisce con lo STESSO mezzo con cui il prestito è entrato**
(decisione del 20/08, finora non imposta): il rifiuto arriva dal database e
**nomina** il mezzo giusto. Restituire dalla banca soldi entrati in cassa
farebbe risultare denaro uscito da dove non era mai entrato.
* 29/08 — **La riserva prima di restituire resta 5.000 € ma la cambia Alessio**
da *Cassa → Prestiti*, senza migrazione. ⚠️ **Vuoto e zero sono due risposte
diverse**: vuoto vale il ripiego di 5.000, zero vuol dire «nessuna riserva».
* 29/08 — 🔴 **LA SORVEGLIANZA DEI LAVORI ESCE DA CIÒ CHE SORVEGLIA.** La
sentinella controllava cinque lavori automatici ed era essa stessa un lavoro
automatico: se si fermava, **nessun dato da nessuna parte** lo diceva
(misurato: la tabella dei battiti aveva cinque righe e nessuna era la sua).
Ora lascia il proprio battito, e a guardarlo è **il gestionale quando Alessio
lo apre** — che è fuori dai lavori pianificati. ⚠️ **Il prezzo, dichiarato**:
se non apre il gestionale per due giorni, per due giorni nessuno guarda. È
comunque un'altra cosa rispetto a «non guarda nessuno mai».
* 22/08 — I PRESTITI DI PRIVATI non hanno scadenza: il gestionale non chiede
quando restituire, dice solo quanto si può restituire adesso.
* 23/08 — In Cassa quattro riquadri piccoli invece di tre grandi, con in evidenza
quanto contante dovrebbe esserci e quanti soldi in banca. Via il paragrafo
esplicativo lungo e i «movimenti recenti» in fondo.
* 23/08 — Il riquadro sconti/omaggi mostra SOLO gli omaggi con causale «altro»,
con la percentuale calcolata come omaggi «altro» ÷ (incassato + omaggi a
listino). Sconti e omaggi restano distinti nel resto del gestionale.
* 25/08 — DUE CONTI CORRENTI: struttura predisposta, schermate NO finché il conto
è uno. (Nota: una schermata Cassa → Conti correnti è stata costruita da Code il
25/08 senza mandato; Alessio l'ha poi accettata perché senza di essa il rifiuto
dei movimenti sarebbe un vicolo cieco.)
* 25/08 — Un movimento di banca deve avere un conto; finché il conto è uno lo
mette il gestionale da sé.
* 25/08 — In produzione NON deve nascere nessun conto bancario inventato: la
banca la sceglie Alessio.

## La tasca di Alessio

* 🔴 30/08 — **LA TASCA È UN TERZO SOGGETTO, accanto a Borgo 58 e a Orto
Borgo 58, e ha un saldo suo.** Alessio tiene contanti propri e ci compra roba
per il progetto **senza fattura**, da prima che esistesse la partita IVA. Non
è deducibile, e **lui non la dichiara**: vuole solo saperne il conto.
  ⚠️ **Non è la stessa cosa delle anticipazioni del socio** (Blocco 7 del
  15/08): quelle sono spese fatte **per conto della società**, che la società
  poi pareggia. La tasca no — non c'è niente da pareggiare, e infatti **non
  registra nessuna entrata**.
* 🔴 30/08 — **LA TASCA REGISTRA SOLO USCITE, MAI ENTRATE.** Non è una
convenzione: è cosa la tasca è. Un'entrata in tasca sarebbe denaro che il
progetto restituisce ad Alessio, cioè un pareggio — che è precisamente la
cosa che lui ha detto di non voler fare.
* 🔴 30/08 — **DALLA TASCA SI PUÒ SCEGLIERE SOLO «INDEDUCIBILE», E
SCEGLIERE ALTRO DEV'ESSERE IMPOSSIBILE.** Non «sconsigliato», non
preselezionato: impossibile. ⚠️ **Il vincolo sta nel DATABASE, non nella
schermata** — una regola nella schermata la aggira chiunque scriva da
un'altra porta, ed è la stessa ragione per cui in questo progetto gli
invarianti sono vincoli e non controlli di interfaccia.
* 🔴 30/08 — **LA TASCA RESTA FUORI DALLA PROIEZIONE FISCALE PER
COSTRUZIONE, non per promemoria.** Non un filtro da ricordarsi di scrivere in
ogni schermata nuova: la separazione deve nascere dal fatto che la proiezione
lavora **per soggetto** e la tasca è un soggetto a sé. ⚠️ *Una cosa tenuta
fuori da un promemoria rientra alla prima schermata che nessuno si ricorda di
filtrare.*

* ✅ **COSTRUITA il 30/08 — migrazione `20260830000012`.** Tutte e tre le
regole vivono nel **database**: un trigger su `cash_movements` rifiuta le
entrate e rifiuta qualunque regola diversa da «Indeducibile» (riempiendola da
sé quando nessuno la nomina); due trigger su `fiscal_settings` e
`scenari_proiezione` impediscono di dare alla tasca dei parametri fiscali o
una previsione — **è così che resta fuori dalla proiezione per costruzione**.
  ⚠️ **Ed è per questo che nessuna delle diciannove schermate esistenti la
  offre**: `getEntities()` restituisce i soggetti **per nome** (`srls`,
  `agricola`, `tasca`), e chi apre un menu a tendina nomina quelli che vuole.
  Non c'è nessun filtro che qualcuno debba ricordarsi di scrivere.
  ⚠️ **Si registra dalla Prima nota**, scegliendo il soggetto: lì il verso è
  uno solo e la schermata **dice perché**, invece di sembrare rotta.
  ⚠️ **`speso_dalla_tasca()` non si chiama «saldo»**: da lì escono soldi e
  basta, quindi un saldo sarebbe sempre negativo e si leggerebbe come un
  debito. Quello che serve è il **conto**: quanto e per cosa.
  ✅ **Provata con due rotture su controlli diversi**: tolto il rifiuto delle
  entrate diventa rossa la prova dell'entrata; fatta sovrascrivere in silenzio
  la regola diversa, diventa rossa quella della regola. E tutta la verifica
  vive dentro una **sotto-transazione annullata** — zero righe lasciate, zero
  lapidi, registro delle cancellazioni acceso per tutto il tempo.

## Quanto è costato il progetto

* 🔴 31/08 — **È UN'ETICHETTA SU UN'USCITA DI CASSA, NON UNA SEZIONE
SEPARATA.** Una sezione creerebbe due verità sulla stessa spesa e andrebbe
smontata dopo l'apertura; un'etichetta si smette solo di usare.
  ⚠️ **E non è `tag_anticipazioni`**: quelle sono le etichette delle spese che
  la società *rimborsa*, e un investimento non è un rimborso. Attaccarlo lì
  darebbe due significati alla stessa tabella.
* 🔴 31/08 — **IL TOTALE SI DIVIDE PER SOGGETTO: Borgo 58, la tasca, e la
loro somma.** Un investimento dalla tasca e uno di Borgo 58 sono due fatti
diversi, e *un numero solo direbbe quanto è costato aprire nascondendo chi
l'ha pagato*.
* 🔴 31/08 — **«IN COSA» E «CON QUALI SOLDI» NON VOGLIONO CAMPI NUOVI**: la
causale e la nota dicono già in cosa, il mezzo e il soggetto dicono già con
quali soldi.
* 🔴 31/08 — **SERVE FINO A MARZO 2027 E POI DECADE**: non si costruisce
niente di permanente attorno — nessun lavoro pianificato, nessuna scadenza,
nessuna tabella nuova. Dopo l'apertura basta smettere di usarla.
  ⚠️ **SUPERATA IN PARTE IL 07/11/2026** (vedi la voce del 07/11 qui sotto):
  lo SPESO resta questa etichetta e non si copia da nessuna parte, ma il
  PREVISTO ha ora le sue tabelle (`piano_*`), e serve anche dopo l'apertura,
  fino a ottobre 2027.
* 🔴 07/11/2026 — **IL PIANO DELL'INVESTIMENTO: il previsto voce per voce,
  accanto allo speso.** Richiesta di Alessio, con 7 scelte approvate il 07/11:
  1. l'acconto è quello che si paga prima di aprire;
  2. il mese 1 è il mese dell'apertura (aprile 2027), e le rate si contano da
     lì, così se l'apertura slitta si cambia una data sola;
  3. l'IVA si sceglie voce per voce (affitto, bolli, assicurazione: 0);
  4. l'affitto è nel gruppo E «avvio», non negli arredi;
  5. il foglio del 21/05 entra come punto di partenza su work, dopo che
     Alessio ha visto l'elenco corretto;
  6. le spese vere si collegano **a mano** alla voce, mai indovinate da
     parole, date o importi;
  7. una voce con le rate che non tornano (✗) si salva lo stesso, perché è
     una simulazione.
  🔴 **Nessuna seconda verità sullo speso**: il piano legge le spese segnate
  «investimento» tramite `piano_collegamenti`, e una spesa collegata non può
  perdere l'etichetta di nascosto (trigger, migrazione `20261107000001`).
  ⚠️ **Le rate del piano non vanno in `scadenze_previste`**: le conterebbe due
  volte nella previsione di cassa.

* ✅ **COSTRUITA il 21-22/09/2026 — migrazione `20260921000003`, richiesta C11, proposta #121 unita in `slave`.** ⚠️ **Applicata al solo progetto di prova**: sul gestionale vero non c'è ancora niente di tutto questo, e dove sia arrivata quella migrazione lo dice `npm run migra`, non questa riga. ⚠️ **E nessuna mano l'ha provata**: quello che è verificato lo è dalla verifica della migrazione e dalle prove automatiche — nessun movimento, nessuna nota e nessuna fattura sono stati creati per guardare.
  `cash_movements.e_investimento`, booleano che nasce spento su ogni riga.
  ⚠️ **Nessuna classificazione automatica**: non si deduce da data, causale,
  importo, fattura né dalle parole della descrizione. Etichetta a mano
  Alessio, una riga per volta, e il quesito **L19** alla commercialista resta
  aperto senza che niente ne anticipi la risposta.
  ⚠️ **I due divieti stanno nel database**, non nella schermata: un vincolo
  `check` rende **impossibile** marcare un'entrata (anche dopo, anche
  scrivendo da un'altra porta), e un trigger rifiuta un'uscita con una
  **causale di sistema**, nominandola.
  🔴 **Ed è così che rimborsi, pareggi e anticipazioni non contano due
  volte**: il riconoscimento è `cash_causali.di_sistema` — una colonna, mai
  una frase letta in una descrizione — cioè la stessa condizione con cui
  `rettifiche_fiscali()` esclude dai costi ciò che non è un costo dal 15/08.
* 🔴 21/09 — **UN INVESTIMENTO ANTICIPATO PER CONTO DELLA SOCIETÀ ENTRA NEL
COSTO: una volta sola, sotto Borgo 58, e uguale prima e dopo il rimborso.**
Decisione di Alessio, e **rovescia** quello che la prima stesura aveva
dichiarato poche ore prima («non entra»).
  🔴 **La ragione per cui non entrava era un buco, non una scelta**: la
  spesa non vive in `cash_movements` ma in `anticipazioni_socio`, e in prima
  nota compare solo il **rimborso**, con causale di sistema — giustamente
  non marcabile. Con l'etichetta solo sui movimenti di cassa, quel denaro
  non aveva **nessuna porta** da cui entrare. ⚠️ *Un'etichetta che manca nel
  punto in cui vive la spesa non è una regola prudente: è un buco
  silenzioso.*
  ⚠️ **L'etichetta sta anche su `anticipazioni_socio`**, e **non** su
  `tag_anticipazioni`: quello dice *perché* hai anticipato, non *se* la
  spesa appartiene all'investimento iniziale.
  ⚠️ **Il soggetto arriva da sé**: `entity_id` è già la società per conto
  della quale hai pagato, quindi basta raggruppare per soggetto — nessuna
  regola che dica «le anticipazioni vanno sotto Borgo 58». E una nota
  intestata alla **tasca** è rifiutata, così il totale della tasca resta per
  costruzione fatto delle sole uscite della tasca.
  ⚠️ **Prima e dopo il rimborso è lo stesso numero, per costruzione**: il
  conteggio legge l'importo e non guarda `pareggiata_il`. Il rimborso chiude
  un debito, non annulla una spesa.

* 🔴 21/09 — **FATTURA, ANTICIPAZIONE E RIMBORSO NON FANNO TRE COPIE DELLO
STESSO COSTO, e il doppione si IMPEDISCE invece di scartarlo in silenzio.**
  Il modello permette davvero, per la stessa fattura, sia una nota sia il
  movimento che la paga. La chiave è `supplier_invoice_id` — un
  **identificativo**, mai un importo, una data o una parola — e marcare la
  seconda viene **rifiutato**, dicendo quale delle due è già contata e come
  cambiare idea.
  ⚠️ **I due guardiani si guardano a vicenda e in tutt'e due gli ordini**:
  sono `before insert or update` senza filtro di colonna, quindi prendono
  anche chi marca prima e collega la fattura dopo.
  ⚠️ **E una nota collegata a una fattura non sparisce**: se nessun
  pagamento di quella fattura è marcato, la si marca e conta. La decisione
  del 16/08 — *«collegata vale solo come debito»* — **resta vera dov'è
  nata**, nel conteggio **fiscale**, che non è toccato. Qui la domanda è
  un'altra: *quanto denaro è uscito per il progetto*, non *quanto costo è
  deducibile*.
  ⚠️ **Il pagamento di una fattura resta marcabile**, ed è voluto: quel
  movimento nasce **senza causale**, e in prima nota è l'unico posto in cui
  quella spesa compare.
  ⚠️ **L'orto non entra nel totale e non sparisce**: ha la sua riga,
  dichiarata fuori. *Un'uscita marcata che svanisce in silenzio è
  un'etichetta che non fa niente.* E chi entra si decide sul **tipo stabile**
  del soggetto (`entity_type`), mai sul nome visualizzato, che Alessio può
  riscrivere da una schermata.
  ⚠️ **Il totale non si può tagliare a mille righe**: lo aggrega il database
  e ne consegna una riga per soggetto. Il **dettaglio** sì, e allora si legge
  a pagine e si confronta col conteggio dichiarato dall'aggregato: se è più
  corto, la schermata **lo dice**. Il segnale delle letture tagliate non
  copre questo caso — vive sulle letture di elenco, e queste sono chiamate a
  funzione.
  ⚠️ **Non è un numero fiscale**: non cambia deducibilità, IVA, causale né
  nessun conteggio delle imposte, e non crea nessun debito verso Alessio.
  La colonna compare in **una migrazione sola** e in **nessun modulo
  fiscale**, e una prova di forma lo sorveglia invece di affidarlo a un
  promemoria.

## HACCP

* 23/08 — Nei registri lo storico infinito è sostituito da «cosa è successo oggi»
più l'archivio per mese scaricabile e stampabile.
* 23/08 — L'etichetta di un semilavorato porta nome, data di produzione, data di
SCADENZA e condizioni di conservazione. La scadenza è responsabilità diretta di
Alessio: si basa su linee guida sanitarie o analisi di laboratorio.
L'assistente non dice «due giorni» ma «due giorni secondo questa tabella», con
la fonte scritta nel manuale.
* 23/08 — La Tracciabilità sta in HACCP, non in Magazzino.

## Ricette e menu

* 24/08 — QUATTRO STATI su una striscia sola: in sviluppo, pronta per la carta, in
carta, ritirata. Via il «Non in carta».
* 24/08 — FINGER FOOD: «bocconcino» diventa «finger» ovunque; categoria a sé;
composizione FISSA con un pezzo per tipo; costo e allergeni si sommano dai
finger.
* 20/08 — Il PREZZO A PEZZO è l unico prezzo di un finger: *«semmai un
bocconcino dovesse diventare un piatto a sé, creerò una ricetta nuova con un
nome diverso»*. Quindi non serve nessuna regola su quale prezzo vince. ⚠️
Recuperata il 26/08 dai rovesciamenti.
* 24/08 — Il BIS di un finger è una RIGA A SÉ sul conto, non una modifica del
piatto, ordinabile da solo in qualunque turno anche a piatto già servito, al
prezzo per singolo finger.

## Schermate

* 21/08 — Quello che si vede deve entrare in larghezza, MAI scorrimento
laterale (voce per esteso in *Sala e pianta*).
* 22/08 — TUTTE le schermate sono da dito, tranne il manuale HACCP completo e la
stampa adempimenti che nascono per la carta. Il vincolo lo detta lo schermo più
stretto, cioè il cellulare.
* 21/08 — La fascia rossa «DATABASE DI PROVA» in cima a ogni schermata è stata
sostituita da un PALLINO ARANCIONE in basso a destra, perché in cima rubava
spazio sul tablet.
* 24/08 — Le didascalie che ripetono il titolo si cancellano; le altre diventano A
SCOMPARSA da un segno accanto al titolo (che funzioni col mouse e al tocco).
Restano SEMPRE VISIBILI gli avvertimenti — quelli che dicono cosa succede se
premi. Nel dubbio si lascia visibile. Una stessa nota non si ripete nella
stessa pagina.
* 25/08 — Precisazione: le note sotto un campo RESTANO, le spiegazioni accanto a
una spunta NO.
* 24/08 — Via i centesimi dagli importi grandi, tenuti dove il centesimo è il dato
(scontrino medio, costo per coperto). Le percentuali con un decimale.
* 25/08 — Il preconto va a 3,44 mm. NON è definitiva: si decide dopo una stampa su
carta vera. Il ticket di cucina resta a 6,8 mm.
* 25/08 — I bersagli fra 5 e 8 mm nei moduli sono LASCIATI APPOSTA e si
affrontano tutti insieme in un giro loro, non uno alla volta quando capita.
⚠️ **Fatto il 26/08**: zero sotto soglia su 73 schermate, a tre densità.
* 🔴 29/08 — **QUARTA SOGLIA, ACCANTO A TESTO/BERSAGLI/GESTI: ogni campo in cui
si scrive deve valere almeno 16 PUNTI CSS.** Sotto quella misura Safari su
iPhone ingrandisce la pagina da sé appena si tocca il campo, e la pagina
**resta** ingrandita: Alessio la rimette a posto a mano ogni volta.
⚠️ **E le altre tre soglie NON la catturano** — misurato, non dedotto: alla
densità di un telefono non calibrato `.testo-sala` vale **12,09 punti, cioè
esattamente 3,20 mm**. Rispetta il minimo del progetto in pieno e fa zoomare
lo stesso, perché i 16 punti di Safari sono in punti CSS e **non scalano con
la calibrazione**. Misurati 29 campi su 29 sotto soglia in tre schermate.
⚠️ È un **pavimento**, non una taglia: dove la calibrazione è alta non cambia
niente, e sul computer non si applica affatto. Vive in `index.css`, una
regola sola per tutti i campi. Dopo: **zero campi sotto soglia**.
* 🔴 29/08 — **LA LARGHEZZA È UN TELAIO, NON UNA CORREZIONE PER SCHERMATA.**
La forma «blocchetti sul telefono, tabella sul computer» decisa il 25/08 era
stata **ricopiata a mano in 5 schermate su 32**: ora vive in un componente
solo (`ElencoAdattivo`), e una schermata nuova non può più nascere storta.
⚠️ **E la decisione del 21/08 sembrava rispettata e non lo era**: misurato su
60 schermate, **15 costringono a scorrere di lato** e in tutte e 15 lo
scorrimento è **dentro il riquadro**, non nella pagina — quindi un controllo
che guardasse la pagina avrebbe detto zero su tutte e quindici.
* 29/08 — **Una colonna vuota per TUTTE le righe non si mostra sul telefono**,
ma resta sul computer. Nasce dai Fornitori, dove «Categoria» diceva «—» su
tutti e undici. ⚠️ Non si toglie la colonna: il campo **è compilabile** dalla
scheda del fornitore, quindi è un dato legittimo che oggi è solo vuoto.
⚠️ E il criterio è «vuota per tutti», non «vuota su questa riga»: blocchetti
di forma diversa uno dall'altro si leggono peggio di una riga vuota in più.
* 🔴 29/08 — **QUINTA SOGLIA, accanto a testo / bersagli / gesti pericolosi /
  campi da 16 punti: L AZIONE PRINCIPALE DI UNA SCHERMATA STA IN FONDO, LARGA
  QUANTO LO SCHERMO, STACCATA DAL BORDO INFERIORE, e alla stessa altezza in
  tutte le schermate.** Approvata da Alessio il 29/08, e allarga la voce del
  27/08 («il gesto principale sta dove arriva il pollice») da una collocazione
  a una **misura ricontrollabile**.
  ⚠️ **Le tre parti servono tutte, e ognuna chiude un difetto visto in una sua
  schermata**: *in fondo* perche la mano che tiene il telefono ci arriva senza
  spostarsi; *larga quanto lo schermo* perche «Fotografa» era largo un terzo e
  in basso a sinistra, cioe il punto piu scomodo con una mano sola — che e
  esattamente come tiene il telefono mentre l altra regge la confezione da
  fotografare; *staccata dal bordo* perche «Premi e parla» era attaccato al
  bordo inferiore, dove su iPhone c e la barra di sistema.
  ⚠️ **E «alla stessa altezza in tutte» e la parte che si perde per prima**:
  due schermate che fanno lo stesso gesto in due posti diversi si imparano
  peggio di una sola.
  * 🔴 **30/08 — I DUE NUMERI, decisi da Alessio dopo che la prima cura non
    era bastata: lo stacco dal bordo vale UN CENTIMETRO VERO, il pulsante e
    alto UN CENTIMETRO E MEZZO VERO, e il testo dentro sei millimetri.**
    Le sue parole guardando le schermate: *«lo stacco che hai messo ieri —
    da 12 a 13 punti — NON E UNO STACCO»*.
    ⚠️ **«VERO» E LA META DELLA DECISIONE, non un rafforzativo.** In CSS
    «0.5cm» non e mezzo centimetro: e la stima di un monitor a 96 punti per
    pollice. Misurato il 30/08 sullo stacco che c era: restava **19 punti su
    ogni schermo**, cioe 5,00 mm a densita 37,8 e **2,95 mm** su un mini
    tablet a 64 — si rimpiccioliva proprio dove le mani sono occupate. Le
    due misure si scrivono con l unita del progetto (`--pxcm`), e la seconda
    vive in una classe (`.tocco-azione-grande`), non in un numero ricopiato
    in ogni schermata.
    ⚠️ **1,2 cm (`tocco-azione`) resta il minimo di un azione principale
    qualunque**: 1,5 e il caso in cui l azione e UNA SOLA e si fa in piedi.
    ⚠️ **E le due schermate devono vedersi UGUALI, non solo misurare uguale**:
    stesso sfondo, stessa forma, stessa larghezza — cambiano solo la parola e
    il simbolo. Misurato il 30/08 su MEMO foto e MEMO voce a tutte e tre le
    densita: 15,00 mm di altezza, 10,00 di stacco, 6,00 di testo, 343 punti di
    larghezza, `rgb(43,38,33)` — identici numero per numero.
* 🔴 **30/08 — LO SPAZIO PER L'OROLOGIO E PER LA BARRA DEL POLLICE È UN
TELAIO, e sta su `#root`.** Alessio apre il gestionale **dall'icona sulla
schermata del telefono**: lì l'app prende lo schermo intero e in cima non c'è
più nessuna barra del browser a tenere il contenuto lontano dall'orologio.
  ⚠️ **Il difetto era DOPPIO, e la seconda metà era invisibile**: lo stacco che
  la barra del pollice metteva in fondo con `env(safe-area-inset-bottom)`
  valeva **zero**, perché quelle variabili restano a zero finché il viewport
  non dichiara `viewport-fit=cover` — che non c'era. *Una riga scritta,
  giusta, e che non poteva avere effetto* — la famiglia della dichiarazione
  perdente del 25/08.
  ⚠️ **STA SU `#root` E NON SUL `Layout`**, ed è una scelta: sul Layout
  resterebbero fuori proprio le tre schermate che si vedono per prime aprendo
  dall'icona — la richiesta del PIN, il modulo di prenotazione, l'informativa.
  ⚠️ **E LA MISURA NON SI SCEGLIE: è quella che dichiara il sistema.** Su un
  computer o su un tablet senza tacca vale **zero** e non cambia niente.
  Nessun numero da tarare, nessun elenco di telefoni da tenere aggiornato — ed
  è questo che ne fa un telaio invece di una pezza.
  ✅ **Misurato a 390 punti su due gusci diversi**, con un orologio finto da 47
  punti: il titolo del modulo di prenotazione passa da **160 a 207** — 47
  esatti — e il logo comincia a **87**, cioè 40 punti **sotto** la fine
  dell'orologio. Senza orologio finto: padding **zero**, guscio **844 = tutto
  lo schermo**, **nessuno scorrimento in più**.
  ⚠️ **Chi chiede «tutto lo schermo» chiede tutto lo schermo MENO il telaio**
  (`844 → 797`, misurato): senza quella riga la pagina scorrerebbe della misura
  dell'orologio su ogni schermata corta, e la cura si vedrebbe come un difetto
  nuovo. Sta anche quella in un posto solo, non nelle sei schermate che oggi
  chiedono l'altezza piena.
* 26/08 — UN MISURATORE NUOVO SI PROVA PRIMA SU UN CASO DI CUI SI CONOSCE GIÀ
LA RISPOSTA, altrimenti misura e non si sa cosa. Nasce dalla terza volta in
due giorni che uno strumento di misura ha mentito. ⚠️ E i numeri già prodotti
da un metro rivelatosi storto NON si citano più come fatti: o si rimisurano, o
si scrivono con la scala accanto. La regola per esteso sta in CLAUDE.md §8.

* 🔴 **30/08 — «NOVE SCHERMATE LARGHE» NON È UN NUMERO PULITO, E VA SCRITTO
COL SUO PERCHÉ ACCANTO.** Il censimento del 30/08 dice **9 schermate larghe
su 71 aperte a 375 punti**, contro le **15 del 29/08**. ⚠️ **Sei di quelle
sparite non sono guarite**: Tracciabilità, Clienti, Fornitori, Scontrinato,
Personale e Cassa/Personale misurano zero **anche perché sul progetto di
prova quelle tabelle hanno meno righe di allora**. Una sola è curata davvero,
il Magazzino.
  ⚠️ **Una tabella corta non sborda, e uno zero misurato su dati magri non è
  una cura.** Il numero va **rimisurato quando il magazzino avrà volume vero**
  — non prima, perché prima direbbe sempre di sì.
  ⚠️ **Perché la nota sta qui e non solo nel riepilogo del 30/08**: un
  riepilogo ha la data nel nome ed è una fotografia per costruzione; questo
  file dice cosa vale adesso. Senza la nota accanto, fra un mese «nove»
  sembrerà un numero pulito e nessuno andrà a rimisurarlo.
  ⚠️ **E il conto giusto è SEI, non sette**: il mandato di stasera diceva
  sette, e la fonte — il [censimento del 30/08](consegne/20260830_i_sette_blocchi_del_pomeriggio.md)
  — ne nomina **sette sparite di cui una curata**. Scritto sei perché è quello
  che la misura dice.

## Fatture e amministrazione

* 16/08 — UN RIFIUTO SI SOLLEVA DOVE NASCE IL PROBLEMA, non dove scatta il
vincolo: togliere «pronta per carta» a un piatto che è in un menu attivo viene
respinto sul gesto, e il messaggio NOMINA il menu dove il piatto si trova.
⚠️ Recuperata il 26/08 dalle annotazioni di collaudo.
* 23/08 — Le fatture le emette Alessio e si generano SOLO DAL GESTIONALE, che poi
le invia a Fatture in Cloud. La fattura nasce dal conto, quindi non c'è niente
da riconciliare. La numerazione deve avere UNA SOLA sorgente.

## Archivio Documenti

* 🔴 **30/08 — L'ARCHIVIO SI GUARDA A SEZIONI, E L'ELENCO DELLE SEZIONI È
CHIUSO.** Fino a stanotte il tipo di un documento era **testo libero**:
«Fattura», «fattura» e «Fatture» sarebbero diventate tre sezioni diverse.
Le **otto** sono sue: Fatture ricevute · Fornitori e DDT · Banca e
finanziamenti · Contratti e affitti · Autorizzazioni e pratiche · Personale ·
Fisco e adempimenti · Attrezzature e garanzie.
  ⚠️ **Vale la regola del 27/08**: i valori scritti a mano prima di stanotte
  **non si buttano e non si indovinano** — entrano nel catalogo **spenti**,
  così i documenti che li portano restano validi e nessuno li propone più.
  *Indovinare a quale delle otto appartenga «Verbale» sarebbe riscrivere un
  suo dato senza che nessuno lo chieda.* Sul progetto di prova ne sono state
  conservate **nove**; in produzione i documenti sono **zero**.
  ⚠️ **Una sezione VUOTA non compare nell'elenco** — qui si cerca un
  documento, e sei riquadri vuoti sono sei righe da saltare ogni volta. Che
  la sezione esista si vede aprendo il menu.
  ⚠️ **E i documenti senza sezione stanno in fondo e si dicono**: nasconderli
  li farebbe sparire dall'archivio.
  ⚠️ **L'ordine è quello del catalogo**, non alfabetico e non per quantità:
  una sezione che si sposta perché è cresciuta è una sezione che si cerca due
  volte.
* 🔴 **30/08 — L'ASSISTENTE PROPONE UNA SEZIONE DELL'ELENCO, NON UNA PAROLA
SUA.** Chiudere il vocabolario avrebbe rotto la posta, che scriveva il tipo
proposto dal modello dritto in archivio. L'elenco arriva al modello dallo
stesso catalogo (`vocabolari_per_assistente`), e il valore che torna **passa
da un filtro**: se non appartiene, arriva **vuoto** — e la schermata lo dice
invece di archiviare nella sezione sbagliata.
  ⚠️ **Solo le sezioni ACCESE arrivano al modello**: proporne una spenta
  rimetterebbe in circolo una parola che l'elenco chiuso ha appena tolto.

## Preventivi ed eventi

* 20/08 — La capienza della sala TORNA a esistere, ma solo per i preventivi:
 somma i coperti di quel giorno e li confronta con
le persone attese, e se l evento accettato la satura la spunta «sala piena» si
accende da sola. ⚠️ Recuperata il 26/08 dai rovesciamenti, e non contraddice la
voce del 14/08 in *Sala e pianta*: là si toglieva il conteggio che decideva se
un cliente poteva prenotare, qui si somma quello che la pianta dice oggi.

## Il gestionale di prova e la copia del vero

* 🔴 30/08 — **DOPO IL COLLAUDO IL GESTIONALE DI PROVA DIVENTA UNA COPIA DI
QUELLO VERO.** Smette di essere un mondo inventato: quello che si prova si
prova sui dati che ci sono davvero.
* 🔴 30/08 — **LA DIREZIONE È UNICA — VERO → PROVA — E IL CONTRARIO DEV'ESSERE
IMPEDITO, non sconsigliato.** Girata, i dati finti finiscono **sopra le
ricette vere**. ⚠️ *Un divieto affidato a chi lancia il comando è un divieto
che regge finché nessuno ha fretta*: la direzione va imposta dallo strumento,
come già fa il controllo che tiene le prove automatiche lontane dalla
produzione.
* 30/08 — **QUANDO SI ALLINEA: all'accensione del computer, più una volta al
giorno se resta acceso.** ⚠️ **Non a un'ora fissa**, e la ragione è sua: *il
computer di notte è spento* — un lavoro pianificato alle tre di notte non
girerebbe mai, e nessuno se ne accorgerebbe.
* 🔴 30/08 — **LA COPIA DICE A SCHERMO DI QUANDO È.** Una copia senza data è
indistinguibile da una copia di stamattina, e chi guarda un numero su un
gestionale di prova deve sapere a quale giorno appartiene. ⚠️ È la stessa
famiglia della fascia che dichiara su quale database si sta scrivendo (16/08):
non serve accorgersi del segno, serve accorgersi **quando cambia**.
* 🔴 30/08 — **LA COPIA NON PARTE SE C'È UN LAVORO IN CORSO: si ferma e dice
perché.** Non aspetta, non salta il turno in silenzio, non sovrascrive.
⚠️ *Una copia che parte in mezzo a un lavoro non fa danno alla produzione —
che è in sola lettura — ma butta via il lavoro sulla prova, e lo butta senza
dirlo.*
* 🔴 30/08 — **L'ALLINEAMENTO È LA PROVA DEL BACKUP.** Ricaricare il
gestionale vero dentro quello di prova **è** il ripristino provato che la
decisione del 23/08 pretende. ⚠️ **E questo è il punto della decisione, non un
effetto collaterale**: così la prova del ripristino smette di essere una cosa
da ricordarsi e diventa una cosa che succede da sé. *La disciplina si degrada,
l'automazione no.*
* 30/08 — **A FINE COLLAUDO SI RESETTANO TUTTI E DUE I GESTIONALI**, non solo
quello di prova.

## Backup

* 23/08 — Il via libera alle migrazioni arriva solo dopo che il backup è fuori dal
computer e PROVATO ricaricandolo, non solo generato.
* 🔴 **30/08 — IL COMANDO DELLE MIGRAZIONI SI RIFIUTA DI TOCCARE IL
GESTIONALE VERO SE L'ULTIMO BACKUP È PIÙ VECCHIO DI 24 ORE.** È il **sesto
freno**, accanto ai cinque che c'erano. ⚠️ **La decisione del 23/08 era una
regola scritta, ed è stata scavalcata il 30/08**: sei migrazioni sono entrate
nel gestionale vero senza backup, e l'ultimo era del 23. *Una regola che vive
come intenzione si degrada quando la giornata è lunga* — quindi diventa una
condizione che ferma il programma, nella stessa forma della rete che già
impedisce di applicare ciò che non è passato dal progetto di prova.
  ⚠️ **IL LIMITE, DICHIARATO, E NON È PICCOLO**: il comando sa **quando** è
  stata fatta la copia. **Non sa che sia stata portata fuori dal computer**, e
  **non sa che il ripristino sia stato provato**. La decisione del 23/08 chiede
  tutte e tre le cose: qui se ne automatizza **una**, e le altre due **restano
  di Alessio** — dette a voce alta nel rifiuto stesso, invece di sparire dentro
  un «fatto».
  ⚠️ **Una copia recente ma INCOMPLETA non vale**: si pretende che la cartella
  contenga il conteggio delle righe, che il backup scrive verso la fine. Una
  cartella lasciata da un backup interrotto ha il nome con l'ora giusta e
  dentro non ha niente — sarebbe *una copia recente che non è una copia*, cioè
  un freno che si lascia soddisfare da un guscio.
  ⚠️ **E il quando si legge dal NOME della cartella, non dalla data del file**:
  il nome è l'ora in cui la copia è stata presa e resta vera anche se la
  cartella viene messa su una chiavetta; la data del file cambierebbe a ogni
  copia e direbbe «recente» di un backup vecchio spostato ieri.
  ⚠️ **Il freno viene PRIMA degli altri cinque**, ed è una scelta: è quello che
  protegge i dati, ed è il più rapido da soddisfare — un comando solo, meno di
  un minuto. Il rifiuto lo nomina, perché *un rifiuto senza gesto d'uscita è un
  vicolo cieco*.
  ✅ **Provato come vuole la regola — due rotture su controlli diversi**: tolta
  la pretesa che la copia sia completa diventa rossa **una** prova (quella sul
  guscio); tolto il confronto sull'età ne diventano rosse **due** (il limite e
  il suo bordo), e nessuna delle due è la prima. Più il freno **esercitato
  dentro `npm run migra`**, non solo nelle sue funzioni: col limite forzato a
  zero il comando si è fermato, col limite normale è passato oltre.
  🔴 **Ed esercitarlo ha trovato un difetto che rileggerlo non aveva trovato**:
  la riga di riscontro stampava «`undefined` ore fa».

* 25/08 — Le tre migrazioni che si fermano nel loro blocco di verifica durante una
ricostruzione da zero SI LASCIANO COSÌ: il segnale è onesto e spiegato, e
riscrivere un file già applicato costa una regola per guadagnare silenzio.

* 🔴 **30/08 — UNA VERIFICA NON SPEGNE MAI IL REGISTRO DELLE CANCELLAZIONI.**
Le verifiche delle migrazioni costruiscono e cancellano righe dentro il
gestionale **vero** — fra cui un conto, che il 26/08 è stato deciso che sta
**dentro** quel registro — e per poter ripulire lo **spegnevano**. Misurato
il 30/08: **23 file di migrazione**, **30 occorrenze**, il più vecchio del
20/08. La verifica resta (*provare dove conta è giusto*), la pulizia no.
  ⚠️ **La strada scelta è una terza**, e non una delle due poste: la verifica
  **non cancella, ANNULLA** — vive dentro una sotto-transazione che alla fine
  viene fatta rientrare, quindi non c'è niente da cancellare e la guardia
  resta accesa per tutto il tempo. ✅ **Provata**, non dedotta: dentro la
  sotto-transazione il conto esiste, fuori restano zero conti, le lapidi sono
  **10475 prima e 10475 dopo**, zero trigger spenti.
  ⚠️ **Perché non le altre due.** Far *registrare* la cancellazione di prova e
  poi togliere la lapide vuol dire scrivere righe finte in un registro
  **esibibile** e poi correggerlo — il difetto chiuso il 19/08. Usare **solo
  tabelle fuori dal perimetro** vuol dire provare lo scarico senza toccare i
  conti, cioè provare un'altra cosa.
  ⚠️ **Le 23 di prima NON si riscrivono** (regola del 23/08): sono congelate
  in `tests/unita/registro-cancellazioni-acceso.test.js`, che diventa rossa
  se ne compare una ventiquattresima — e anche se una delle 23 viene
  sistemata e nessuno la toglie dall'elenco.


* 🔴 **30/08 — UNA PROVA NON TOCCA MAI LE TABELLE DOVE ALESSIO METTE ROBA
SUA.** Non «le tocca con prudenza», non «le rimette a posto»: **non le
tocca.** Una prova che scrive dentro le ricette, i prodotti, i fornitori o i
conti veri lascia dietro di sé righe che nessuno può distinguere dalle sue —
ed è già successo (il 26/08 una riga di prova è rimasta nel gestionale vero
perché una variabile era stata riusata tre volte).
  ⚠️ **La strada è quella scelta il 30/08 e vale come regola, non come
  espediente**: la verifica **non cancella, ANNULLA** — vive dentro una
  sotto-transazione fatta rientrare alla fine. Non c'è niente da cancellare,
  quindi non c'è niente da sbagliare cancellando.
  ⚠️ E ne discende la seconda metà, che è la stessa cosa detta dall'altro
  verso: **il registro delle cancellazioni non si spegne mai.** Se non si
  cancella niente, non c'è nessuna lapide da nascondere — e la guardia resta
  accesa per tutto il tempo della prova.

* 🔴 **30/08 — IL VOLUME PER LE PROVE NON SI TIENE IN MAGAZZINO: una prova si
costruisce il volume che le serve e poi lo butta.** Non si lasciano in giro
migliaia di righe finte «perché prima o poi serviranno a provare che regge».
  ⚠️ **Non è una regola nuova: è quella del 27/08 applicata alla quantità** —
  *un esempio si costruisce, non si prende in prestito*. Là diceva **da dove**
  prendere i dati di una prova, qui dice **quanti**: le mille righe che
  servono a far scattare un limite se le fabbrica la prova che le usa.
  ⚠️ E il prezzo dell'altra strada è misurato, non temuto: un volume tenuto in
  magazzino invecchia, e uno zero misurato su dati magri **si legge come una
  cura** (è successo il 30/08 con sei schermate su nove).

## Caparre

* 26/08 — **La caparra entra in cassa NEL MOMENTO IN CUI LA RICEVI**, non alla
serata. Il cliente ha versato denaro davvero. ✅ Costruito il 26/08: nasce un
movimento di prima nota in contanti con la causale di sistema «Caparra
ricevuta».
* 26/08 — **Alla chiusura del conto la caparra si PROPONE e Alessio conferma**:
mai scalata da sé in silenzio. ✅ Costruito il 27/08: finché non ha scelto
«Scala la caparra» o «Non scalarla», i pulsanti di pagamento restano **spenti**.
La caparra entra come **quota di pagamento** e non come sconto, quindi i ricavi
del conto non cambiano. ⚠️ Con la caparra scalata il conto si chiude con **un
mezzo di pagamento solo**: per dividerlo va scelto prima «Non scalarla».
* 27/08 — **Una caparra più grande del conto: la differenza si RESTITUISCE in
contanti**, ed è un'uscita di cassa con la causale «Caparra restituita»,
distinguibile da un'uscita qualunque. ✅ Costruito.
* 27/08 — **La stessa regola vale per la caparra su un conto OMAGGIATO**: un
omaggio incassa zero, quindi la caparra torna al cliente per intero. Una regola
sola per due casi rari. ✅ Costruito. ⚠️ **Su uno SCONTO no**: lì il cliente paga
qualcosa, e quanto della caparra vada sul conto e quanto torni indietro non
l'ha ancora deciso nessuno.
* 27/08 — Sui conti con caparra scalata resta **un solo modo di pagamento**, ma
la schermata deve **dire perché** invece di sembrare rotta. ✅ Fatto.

## Vini e bevande

* 🔴 30/08 — **VINI E BEVANDE SONO PRODOTTI DEL MAGAZZINO COME TUTTO IL
RESTO.** Parole sue: *«non vedo motivi per non trattare vini e bevande come
tutto il resto»*. Una bottiglia è un prodotto comprato come la carta forno —
fornitore, prezzo d'acquisto, giacenza, scorta minima, lista della spesa — e
su un'osteria il conto lo fa il vino. ⚠️ **Non è un modulo nuovo**: si riusa
quello che c'è.
🔴 **Misurato prima di costruire, e la risposta era peggiore della domanda**:
la carta (`bar_items`) non aveva **nessun** legame col resto del gestionale —
zero chiavi esterne in entrata, zero in uscita, zero funzioni del database che
la nominassero. E una bottiglia venduta finiva sulla comanda **come testo
libero**, quindi un vino della carta e un nome digitato a mano erano la stessa
identica riga: nessuno poteva contare quante bottiglie erano uscite.
*(Fatto il 30/08 — migrazione `20260830000002`.)*
* 🔴 31/08 — **IL MAGAZZINO SI DIVIDE IN SETTE MONDI**, in quest'ordine:
**Alimentari · Vini · Bevande · Liquori e distillati · Materiale di consumo ·
Pulizia e sanificazione · Varie ed eventuali.**
  ⚠️ **Fino a stanotte erano DUE** — 'alimenti' (15 categorie) e 'materiali'
  (6) — quindi un vino finiva dentro la categoria «Bevande» del mondo
  'alimenti', **in mezzo alla farina e al pesce**.
  ⚠️ **«Pulizia e sanificazione» e «Varie ed eventuali» erano CATEGORIE e
  diventano mondi loro**; le altre quattro dei materiali restano dentro
  «Materiale di consumo».
  ⚠️ **«Bevande» non si spegne e non si duplica: CAMBIA MONDO.** Spegnerla e
  crearne una gemella lascerebbe due parole per la stessa cosa — il difetto
  chiuso il 30/08 con «Varie ed eventuali» e «Altro».
  ⚠️ **Si è fatto adesso perché adesso costa zero**: misurato il 31/08 sul
  gestionale vero, gli ingredienti sono **zero**. Fra un mese la stessa
  modifica avrebbe dentro una decisione su ogni riga già scritta.
  ⚠️ **Vini e Liquori nascono con categorie PROPOSTE**, da correggere
  leggendo: senza, quei due mondi nascerebbero vuoti e un vino non avrebbe
  dove stare. È il precedente del 29/08 sui materiali.
  *(Migrazione `20260831000001`.)*
* 🔴 31/08 — **L'ANNATA ESCE DALLA DESCRIZIONE E DIVENTA UN CAMPO SUO.**
Attua la voce del 30/08 qui sotto — l'annata resta una confezione, ma smette
di vivere dentro un testo libero.
  ⚠️ **Nasce vuota, e vuoto non è zero**: quasi niente ha un'annata.
  ⚠️ **E l'ORDINE al fornitore la dice**: con due annate a catalogo,
  «Nero d'Avola Contrada Sole — 6 bottiglie» è un ordine che il fornitore non
  sa evadere, e **sbaglia in silenzio** — la merce arriva lo stesso,
  dell'annata sbagliata. ⚠️ Solo sulla **dicitura sua**: sul nome interno
  l'annata non si attacca, o quel nome somiglierebbe a una dicitura vera.
  *(Migrazioni `20260831000002` e `…003`.)*
* 🔴 31/08 — **IL PRODOTTO DICE SE VA IN CARTA**, ed è un segno a sé.
⚠️ **I sette mondi non bastano**, ed è la ragione di Alessio: *dentro «Vini»
ci sono anche bottiglie che in carta non ci vanno* — il vino da cucina,
l'acqua del personale. **Il mondo dice che cosa è, il segno dice se si
vende**: due domande diverse, e un filtro sul mondo risponderebbe alla prima
credendo di rispondere alla seconda.
  ⚠️ **Nasce falso per tutti**, che è la prudenza nel verso giusto: un
  prodotto che manca dal menu si vede subito, uno che non doveva starci **si
  vende a un cliente**.
  ⚠️ **Un prodotto NON è una riga di carta**: la stessa bottiglia ci sta due
  volte, al calice e alla bottiglia, a prezzi diversi. Il gestionale dice
  *cosa si può mettere*, non riversa il magazzino uno-a-uno.
* 🔴 31/08 — **L'ALLERTA È SULLA CARTA, NON SULLA GIACENZA.** Parole sue:
*«non a giacenza zero: quella capita ogni settimana e rientra col carico
dopo»* — e un'allerta che suona sempre si impara a ignorare. Quello che
invecchia è **il foglio stampato**: la carta porta la data dell'ultima
stampa, e il gestionale dice quante etichette sono entrate e quante uscite da
allora, e da quanti giorni è ferma.
  ⚠️ **Non dice SE ristampare**: mostra i numeri e decide lui. Una soglia
  inventata sarebbe una regola scritta da noi sulle sue cose.
  ⚠️ **Una carta mai stampata non è «ferma da zero giorni»**: resta vuota, e
  chi legge distingue «non l'hai ancora stampata» da «l'hai stampata
  stamattina».
  *(Migrazione `20260831000003`.)*
* 30/08 — **L'ANNATA È UNA CONFEZIONE, NON UNA RIGA NUOVA.** L'ingrediente è
«Nero d'Avola del produttore X»; ogni annata è una confezione comprata sotto
di lui, con la sua data e il suo prezzo. È la struttura prodotto/ingrediente
del 27/08, riusata — non se ne fa una seconda, o l'elenco raddoppia a ogni
vendemmia. ⚠️ **Conseguenza: nessuna colonna nuova.** `articoli_fornitore` ha
già descrizione, marca, formato, fornitore e storico prezzi.
* 30/08 — **LA RESA IN CALICI ESISTE SOLO PER CIÒ CHE SI VENDE AL BICCHIERE.**
Una bottiglia fa sei calici, e vendere un calice scarica un sesto. ⚠️ Tutto il
resto lo vende **a bottiglia intera** e **non terrà birra alla spina**: niente
fusti, nessun altro caso di resa, e la colonna nasce vuota su tutte le voci.
* ~~30/08 — **LE BOTTIGLIE APERTE E NON FINITE NON HANNO UN GESTO APPOSTA**: le
sistema il conteggio dell'Allineamento, che esiste per questo.~~
**SUPERATA IL 31/08**, su sua richiesta — vedi la voce qui sotto.
* 🔴 31/08 — **LA BOTTIGLIA APERTA E QUELLA BUTTATA HANNO I LORO GESTI.**
Rovescia la voce qui sopra, chiesta da lui stanotte insieme agli altri due
punti dei vini.
  ⚠️ **La ragione del 30/08 non era sbagliata e resta scritta**: il conteggio
  dell'Allineamento *sistema* davvero una bottiglia mezza vuota. Quello che
  non fa è **distinguere** un fondo buttato da un calice venduto — nei conti
  finiscono uguali, e sono due fatti diversi: **uno è ricavo, l'altro
  perdita**.
  ⚠️ **Aprire NON scarica niente**, e la schermata lo dice: scaricano i calici
  quando si vendono. Senza quella riga, il primo che stappa e non vede
  cambiare la giacenza pensa che il gestionale si sia rotto.
  ⚠️ **Buttare il fondo scarica come SPRECO**, non come consumo — il motivo
  esisteva già nel vocabolario degli scarichi. E **chiede quanti calici
  restavano**: senza quel numero la perdita non si può contare.
  ⚠️ **L'inventario dice bottiglie E euro**, com'è stato chiesto: un valore da
  solo non dice se manca una bottiglia da cento o dieci da dieci, e sono due
  problemi diversi. **Rilegge** le rettifiche dell'Allineamento senza
  scriverne nessuna.
  *(Migrazione `20260831000004`, schermata *Magazzino → Cantina*.)*
* 30/08 — **LA CARTA RESTA COM'È** — sezioni, ordine di comparsa, come si legge
sul menu. Cambia solo che ogni voce dice **quale prodotto consuma**.
⚠️ E quando non lo dice, la schermata lo **dichiara** («non collegata: non
scarica la cantina e non ha margine») invece di mostrare un margine vuoto.

## Produzioni

* 🔴 30/08 — **TOCCARE UNA PREPARAZIONE LA METTE FRA LE COSE DA FARE, E NON
APRE NIENTE.** Il modulo di registrazione si apre **solo** da «Registrala»,
con la preparazione già scelta. Prima il tocco faceva due cose in una, e la
schermata era lunga anche quando si stava solo guardando cosa c'era da fare.
⚠️ **Il prezzo è dichiarato**: per registrare una cosa appena finita servono
due gesti invece di uno.
* 30/08 — **«REGISTRALA» DEVE FARE QUELLO CHE DICE**: apre il modulo. Prima
prometteva di registrare mentre portava a un modulo già aperto più sotto.
* 30/08 — **«DA FARE» È UNA SEZIONE SUA IN CIMA**, con un titoletto e i suoi
quadrotti; l'elenco completo delle preparazioni sta più giù. Prima erano
incollate e i due gesti si confondevano.
* 🔴 30/08 — **L'ELENCO DELLE PREPARAZIONI È IN QUADROTTI SUL TELEFONO E SUL
COMPUTER**, e qui il computer **non fa eccezione**. La ragione è sua: *quell'
elenco non ha colonne da confrontare, ha un nome e tre informazioni in fila* —
una tabella serve a incolonnare numeri.
* 30/08 — **Restano com'erano e non si toccano**: la ricerca, l'ordine
alfabetico, lo storico dentro ogni voce e «Rendila ricorrente». *«La schermata
è carina sia su pc che su cell»*: si sistema, non si rifà.

## Materiali di consumo

* 30/08 — **«IMBALLAGGI E ASPORTO» DIVENTA «VARIE ED EVENTUALI»**: l'asporto
non lo farà. Le altre cinque categorie vanno bene così.
*(Fatto — migrazione `20260830000001`, applicata in produzione il 30/08.)*
* 30/08 — **«ALTRO» SPARISCE DAI MATERIALI DI CONSUMO** e resta solo fra gli
alimenti. «Varie ed eventuali» e «Altro» sono la stessa idea in due posti, e
fra i materiali ne resta uno solo — il suo. ⚠️ **Non si cancella**: gli
alimenti che ce l'hanno addosso lo tengono.
*(Fatto — migrazione `20260830000003`.)*

## Rovesciamenti — come si tiene l'elenco

* 27/08 — **L'indice dei rovesciamenti si GENERA, non si tiene a mano**
(`npm run indice`), e una prova automatica diventa rossa se resta indietro.
* 27/08 — **I numeri doppi e i buchi NON si rinumerano**: ogni riepilogo già
scritto li cita, e rinumerare romperebbe le citazioni. Si distinguono con la
**data**.
* 26/08 — **La caparra tenuta per un cliente che non si presenta è una VOCE A
SÉ**, ritrovabile separatamente dagli incassi del servizio, così a fine anno si
sa quanto è entrato senza aver servito nessuno. ⏳ *Non ancora costruito.*
* 26/08 — **La caparra per BONIFICO si prepara adesso e resta SPENTA** finché
non esiste un conto corrente. ✅ Costruito: a tenerla spenta è il fatto che
`conti_bancari` sia vuota — non un interruttore da ricordarsi di girare. Il
giorno che Alessio registra il conto **si accende da sé**.
* 26/08 — *(conseguenza, non decisione)* Togliere una caparra **storna anche il
movimento di cassa** e dice di quanto scende il saldo, secondo la regola del
16/08 sui documenti che hanno generato un effetto.

## Registro delle cancellazioni — il perimetro

⚠️ Il criterio di partenza è dell'08/08/2026 e **non è toccato**: nel registro
sta «ogni riga cancellata dalle tabelle economicamente o legalmente
rilevanti». Qui sotto c'è chi Alessio ha detto che ci sta e chi no. Lo stato
vivo si chiede a `perimetro_da_decidere()` e `perimetro_da_sistemare()`, mai a
questo elenco: **qui c'è la decisione, là c'è il fatto.**

* 26/08 — **DENTRO: il conto del tavolo** (`orders`). Rovescia la scelta
dell'08/08 di lasciarlo fuori: allora era una testata con un totale, oggi porta
il riferimento allo scontrino emesso, il prezzo del coperto fotografato e il
mezzo di pagamento. Le sue righe e i suoi pagamenti erano già dentro.
* 26/08 — **DENTRO: gli scarichi di magazzino** (`stock_consumptions`) e **le
rettifiche di giacenza** (`rettifiche_giacenza`). Portano il costo fotografato
e il valore in euro: il food cost reale, che fra sei mesi non si ricostruisce.
* 26/08 — **FUORI: il resto del magazzino, per ora** — `stock_lots`,
`produzioni`, `trasformazioni_dichiarate`. ⚠️ «Per ora» è la sua parola: da
riguardare. Il prezzo, il giorno che si riguarda, è che un lotto cancellato
porta via il numero di lotto del fornitore, cioè ciò che serve in un richiamo.
* 26/08 — **FUORI: gli ordini ai fornitori**, testata e righe. ⚠️ La ragione va
detta giusta: `ordini_fornitore_righe` **un importo ce l'ha**, `prezzo_atteso`
— misurato aprendo le colonne. È un prezzo *atteso*, cioè una previsione
scritta quando l'ordine parte; quanto si è pagato lo dice la fattura, che è
tracciata dall'08/08.
* 26/08 — **FUORI: la spesa spicciola.** Aperte le colonne, non c'è nessun
importo: è la lista di cosa prendere al supermercato.
* 26/08 — **FUORI PER ORA: la posta** — `posta_ricevuta`, `posta_allegati`,
`posta_azioni`. Da riguardare quando la posta sarà davvero collegata
all'archivio.
* 26/08 — **LE CAPARRE RESTANO IN SOSPESO**, in attesa della misura sul
movimento di cassa. ⚠️ Vedi il referto: quella misura è stata fatta, e la
risposta è che **una caparra non genera nessun movimento**. La decisione sul
registro va presa dopo aver deciso cosa fare del buco, non prima.
* 26/08 — **Le tabelle non ancora classificate si segnalano e basta.** Alessio
le guarda una per una più avanti. ⚠️ Vuoto e «fuori» sono due stati diversi e
il controllo li distingue: una decisa fuori sparisce dall'elenco, una vuota
resta lì a chiedere.

## Quesiti per i consulenti

* 24/08 — Ogni domanda per Laura, la consulente del lavoro, la biologa, l'ASP o le banche va in
`docs/quesiti/QUESITI_CONSULENTI.md` NELLO STESSO MANDATO in cui nasce. Nessun
importo: il repo è pubblico. Alessio le domande le fa DI PERSONA, quindi serve
anche una versione stampabile per persona con lo spazio per le risposte.


---

## Lavori decisi ma NON da costruire adesso

Sono qui perché non si perdano, **non** perché si facciano. Toccano
ricettario, magazzino, carichi e food cost **insieme**, e a metà
lascerebbero il gestionale peggio di com'è. Avranno una sessione loro con
la finestra intera.

| cosa | dove sta la decisione |
|---|---|
| ~~separazione prodotto / ingrediente~~ — ✅ **FATTA il 27/08** (migrazioni `20260827000018`, `…020`, `…024`): la riga era rimasta qui, e il 29/08 ha fatto credere che il lavoro non ci fosse | *Prodotti, ingredienti e prezzi* |
| spesa multi-foto | *Assistente — foto* |
| media e trend dei prezzi | *Prodotti, ingredienti e prezzi* |
| recupero delle decisioni del 14-21 agosto | *Copertura*, qui sopra |
| separare la coda dei lavori dalle decisioni aperte in `CODA_E_DECISIONI.md` | deciso il 25/08 |

⚠️ **E nemmeno «intanto preparo il terreno».** Un terreno preparato per un
lavoro che non si fa è codice che nessuno chiama, e in questo progetto è
già stato tolto una volta.

* 10/12 — Food cost e coperti seguono il **giorno dell'incasso** anche per i conti pagati in seguito (confermato da Alessio il 9/12).
