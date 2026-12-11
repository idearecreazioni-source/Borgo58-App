# Rilascio dell'11/12/2026 — le correzioni della revisione del 9/12

PR 539-550, uniti in `master` con la #551. Lo sconto all'incasso resta fermo
(`--salta 20261201000001 --salta 20261203000002`).

## Cosa entra nel database

| Versione | Cosa fa |
|---|---|
| `20261210000001` | avvisi e posta: un invio o una lettura falliti non risultano riusciti |
| `20261210000002` | la caparra di un evento nella fattura non si conta due volte |
| `20261210000003` | chiusure dei conti e «chiudi senza incasso, con motivo» |
| `20261210000004` | solo il titolare può chiudere senza incasso |
| `20261210000005` | la spesa della lettura delle schede prodotto |
| `20261210000006` | i controlli che tacevano ora avvisano |
| `20261210000007` | conti e allergeni letti da MEMO, versione della scheda |
| `20261210000008` | chiudere un conto chiede un ruolo; numeri di fattura riconosciuti meglio |

## Dopo il rilascio

Funzioni da pubblicare: quelle cambiate. La PEC del 10/12 con la fattura dentro
`postacert.eml` torna da leggere; il PDF del contratto d'affitto rimasto senza
documento si ricollega in Archivio.

## Com’è andata

Copia di sicurezza `2026-12-11_1015`. Migrazioni 8 su 8, 549 registrate in produzione. Funzioni pubblicate:
ascolta-voce, controlla-testo, documento-leggi, fattura-spedisci, leggi-foto, memo-chat,
operazioni-atomiche, posta-in-arrivo, posta-leggi, ricetta-da-link, schede-prodotto. Sito da `master`
c33a14fa. La PEC del 10/12 è stata riletta e la fattura è stata riconosciuta.
