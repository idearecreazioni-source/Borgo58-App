# MEMO: la posta non mostra le proposte dei documenti riservati (30/11/2026)

Trovato dalla revisione di sicurezza della L3: la vista `memo_lettura.memo_v_posta` (L1) mostra titolo, tipo, data, controparte, importo, scadenza e sintesi proposti dalla lettura della mail. Se la mail è archiviata come documento e quel documento ha «non far leggere all'AI» acceso, quei campi sono contenuto riservato e arrivavano comunque a MEMO (dalla L3 la chat può interrogare la vista).

## Migrazione 20261130000008
- Per le mail il cui documento è riservato, i campi `proposta_*` escono **vuoti**; mittente, oggetto, data, stato, allegati e «ha un documento» restano.
- Controllo al momento della lettura: se `no_ai` si accende dopo, la vista smette subito; se si spegne, tornano.
- Solo `create or replace view`: stesse colonne, stessi tipi, nessuna funzione, nessun permesso cambiato.
- Verifica nel blocco (su Prova): documento aperto, riservato, mail senza documento, acceso dopo, spento, pulizia senza residui.

## Su work
Copia di sicurezza → migrazione 20261130000008, nessuna funzione online, nessun «Approve». Va nella release B (MEMO), solo con il sì scritto di Alessio.
