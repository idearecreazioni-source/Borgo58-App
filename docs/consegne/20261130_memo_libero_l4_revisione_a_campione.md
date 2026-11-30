# MEMO libero, passo L4 — la revisione a campione delle risposte (30/11/2026)

Piano: `PIANO_MEMO_libero_21-11.md`. La «lettura libera» (L3) è un conto compilato dal modello: non ha il confronto notturno con la pagina delle letture fisse. Questo è il paracadute.

## Cosa fa
- **Ogni lunedì alle 03:45 di Roma, su work**, il database rifà le letture libere dell'ultima settimana (**tutte la prima settimana, poi 5 a campione**) con la stessa porta `memo_interroga`, come titolare, e confronta i numeri con quelli che la chat aveva visto.
- **Avvisa su Telegram solo se i numeri sono diversi in un periodo già chiuso** (finito prima del giorno della risposta). Tutto il resto resta nella tabella `memo_revisioni` (leggibile dal titolare e dal revisore): uguale, cambiata (periodo non chiuso), non rifatta (la scheda oggi non gira), non confrontabile (risposta di prima della L4).
- Stesso impianto del confronto notturno: battito in `stato_lavori`, sentinella (8 giorni di tolleranza), avviso a parte se la revisione stessa si rompe.
- **La chat salva i numeri visti dal modello** (`numeri` nel registro di ogni lettura libera, al centesimo, in ordine, al massimo 60).

## Migrazione 20261130000009
`memo_revisioni`, `memo_numeri_di`, `memo_rivedi_letture_libere`, `lancia_revisione_memo`, il lavoro `memo-revisione-settimanale`. Le due funzioni **non** sono «security definer» (il passaggio al ruolo di sola lettura è vietato lì dentro, provato su Prova); le fa partire pg_cron come proprietario, nessun altro ruolo può eseguirle.

## Prova (su Prova)
Una risposta **sbagliata inserita apposta** (la chat aveva visto 5, oggi sono 0, periodo chiuso) risulta «diversa»; quella giusta «uguale»; un periodo non chiuso «cambiata»; senza numeri «non confrontabile»; scheda che non gira «non rifatta»; scheda con l'errore saltata; campione di 2; finestra nel futuro vuota; funzioni chiuse agli altri ruoli; zero residui. Rilanciata anche su una risposta vera della chat: «uguale».

## Limiti da sapere
- Confronta la risposta della chat con **la stessa scheda rifatta**, non con la pagina: il confronto con la pagina resta alla revisione del lunedì (revisore), che ora ha `memo_revisioni` da leggere.
- Non controlla le parole della risposta: solo i numeri che il modello ha visto.

## Su work (release B, solo con il sì scritto di Alessio)
Copia di sicurezza → migrazione 20261130000009 → funzione `memo-chat` (salva i numeri). Nessun «Approve».
