# MEMO libero, passo L3 — la chat usa la lettura libera (30/11/2026)

Piano: `PIANO_MEMO_libero_21-11.md` (strada B). L1 (ruolo `memo_lettore` + viste) è su work (#494); L2 (la porta `memo_interroga`, #513) è su slave e Prova. Questa PR fa **usare** la porta alla chat di MEMO.

## Cosa cambia
- **Modello:** la chat passa da Sonnet 5 a **Sonnet 5.5** (scelta di Alessio, migliore nell'esperimento del 20/11). Prezzo 1,84 / 9,20 € per milione (già a listino dal 20/11).
- **Nuovo strumento `interroga`:** il modello compila una **scheda** (vista, dal/al, filtri, raggruppa, misure, ordina, limite) e la funzione online la passa tale e quale a `memo_interroga`. Il modello non scrive mai SQL; i nomi li controlla il database contro il catalogo.
- **Catalogo nelle istruzioni:** letto da `memo_catalogo()` a ogni domanda, in ordine fisso, in un pezzo con punto di cache (dopo le istruzioni fisse, prima della Scheda; la data resta ultima). Se il catalogo non si legge, `interroga` non viene offerto e MEMO risponde come prima.
- **Tre secondi imposti qui:** `AbortSignal.timeout(3000)` sulla chiamata (dentro la funzione del database non si poteva). Se scade, il modello riceve «restringi il periodo o aggiungi filtri».
- **Registro in una chiamata a parte:** la porta lascia il ruolo di sola lettura fino a fine transazione, quindi la scheda esatta, le righe arrivate al modello e il riferimento si scrivono nella riga finale di `memo_messaggi.strumenti`, dopo. Anche una scheda **rifiutata** resta nel registro.
- **[Q#] e «lettura libera»:** ogni interrogazione ha il suo riferimento `Q1`, `Q2`… (salvato in `memo_riferimenti` con un identificativo casuale: non è una riga vera). La riga «Dove l'ho letto» dice «lettura libera [Q1]».
- **Celle di testo lunghe:** tagliate a 300 caratteri (con «(testo tagliato)») per non pagare token inutili.
- **Cache col listino:** i fattori della cache si leggono da `costo_modello_ai` (per modello), con la riserva più alta (0,10 / 1,25) se mancano. La migrazione **20261130000007** corregge solo la riga di Sonnet 5.5: lettura dalla cache a **0,05** invece di 0,10.

## Istruzioni al modello
Una sezione «LETTURA LIBERA»: usa la lettura fissa se risponde alla domanda (stesse regole delle pagine); usa `interroga` per ciò che le letture fisse non coprono (incassi e conti di sala, prenotazioni per giorno, personale e turni, «Ho pagato io», prestiti, posta) o per filtri, raggruppamenti, conti e ordini; per «quanto/quanti» usa le misure; se `troncato` è vero, dillo; se la scheda è rifiutata, correggila una volta; cita sempre [Q#].

## Prove
- `tests/unita/memo-chat-lettura-libera.test.js` (19): modello, listino, 3 secondi, errori, schema dello strumento, registro, [Q#], catalogo in ordine fisso e in cache, freni di prima intatti.
- `tests/app/memo-libero-dal-vivo.test.js` (**a pagamento**, solo su Prova, non gira da sola): le tre domande nuove con i numeri confrontati con la porta, una scheda sbagliata, [Q#] senza ripetizioni, cache, e le 17 domande del 15/11 + le 6 del 16/11 con costo medio ≤ 0,09 €.
- Tolta `memo_interroga` da `ORFANE_PIANIFICATE`: ora la chiama memo-chat.

## Su work (solo con il sì scritto di Alessio, **in una release a parte**)
Copia di sicurezza → migrazioni **20261130000006** (L2, se non ancora su work) e **20261130000007** → funzione `memo-chat` (`npm run funzione memo-chat -- --conferma`). Nessun «Approve» (nessun cambio al sito). Prima la migrazione, poi la funzione: la funzione legge le colonne del listino.

## Da sapere
- Il database può continuare a lavorare una domanda anche dopo i 3 secondi (la connessione si chiude, ma non è garantito che l'interrogazione si fermi subito): la protezione vera resta una vista sola, 200 righe e 5 anni di intervallo (L2) più il limite di tempo del ruolo `authenticated`.
- Il controllo a campione delle risposte (L4) rifà le letture dalla scheda salvata nel registro.
