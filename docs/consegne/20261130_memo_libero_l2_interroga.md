# MEMO libero, passo L2 — la porta `memo_interroga` (30/11/2026)

Piano: `PIANO_MEMO_libero_21-11.md` (strada B). L1 (ruolo `memo_lettore` + 10 viste `memo_v_*`) è già su work (#494). Questa PR aggiunge solo la porta; MEMO non la usa ancora (la userà al passo L3).

## Migrazione
- **20261130000006** — `memo_interroga`: due funzioni nuove, nessuna tabella, nessuna colonna, nessun cambio di permessi esistenti.
  - `memo_catalogo()` — cosa si può interrogare: le viste `memo_lettura.memo_v_*`, le colonne con il tipo, la colonna di data. Letto dal database, non scritto a mano. `riga_id` non c'è. Solo titolare.
  - `memo_interroga(scheda jsonb)` — la scheda (vista, dal/al, filtri, raggruppa, misure, ordina, limite, colonne) diventa una domanda composta con soli nomi del catalogo (`%I`) e valori convertiti nel tipo (`%L`), eseguita come `memo_lettore`. Solo titolare, `stable`, massimo 200 righe, intervallo di date obbligatorio (max 5 anni) dove la vista ha una data (personale e fornitori sono anagrafiche, senza).

## Regole provate (nel blocco di verifica, su Prova)
Le tre domande che oggi falliscono (prenotazioni per giorno della settimana, incasso di un giorno, quanti dipendenti per ruolo) danno gli stessi numeri delle pagine. Diciannove richieste malevole sono rifiutate (anche filtro `in` senza valore, filtri che non sono un elenco, limite negativo, data infinita, testo di 500 caratteri) con un messaggio «MEMO: …» (vista con SQL dentro, schema `public`/`net`, colonna `riga_id`, operatore con SQL, chiave `sql`, calcolo `pg_sleep`, niente intervallo, intervallo di 200 anni, ordinamento con SQL, `per` su colonna non data, somma su testo). Un testo con l'apice è un dato; `%` e `_` in «contiene» sono lettere. Un non titolare non entra. La porta non è aperta ad `anon` né a `memo_lettore`.

## Differenze dal piano, da sapere
1. **Il registro non sta qui**: la funzione è `stable` e non scrive. La scheda esatta e le righe lette le salva chi chiama (L3, `memo_messaggi.strumenti`).
2. **I tre secondi non si possono imporre dentro la funzione** (provato: `statement_timeout` cambiato dentro una funzione non ferma la domanda in corso). Li mette chi chiama (L3), oltre al limite che Supabase dà già a `authenticated`.
3. **Niente freno sul costo stimato**: `explain` e `set local role` sono vietati dentro una funzione `stable`. Il passaggio al ruolo usa `set_config('role', …, true)`. Restano: una sola vista per domanda, 200 righe, 5 anni.

4. **Una porta per transazione**: dopo la chiamata il ruolo resta `memo_lettore` fino a fine transazione. Una seconda chiamata nella stessa transazione, o la scrittura del registro, fallirebbe. Con PostgREST ogni chiamata è una transazione a sé: il registro (L3) si scrive in una chiamata separata, dopo.
5. **Ore di Roma**: le colonne con data e ora escono e si filtrano in ora di Roma.

## Su work
Copia di sicurezza, migrazione 20261130000006, nessuna funzione online da installare (la porta non è ancora chiamata da nessuno), nessun «Approve» (nessun cambio al sito). Solo con il sì scritto di Alessio.
