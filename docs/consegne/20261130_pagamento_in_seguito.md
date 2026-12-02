# Chiudi, pagamento in seguito — database, pagine, registro e numeri di cassa (30/11/2026)

Piano approvato da Alessio il 29/11 (`PIANO_Chiudi_pagamento_in_seguito_29-11.md` in Ricerche attrezzatura), con le scelte del 30/11: registro permanente senza notifiche, sconto/omaggio all'incasso dopo.

## Migrazioni (in ordine)
- **20261130000001** — `lo_stato_da_incassare`: nuovo stato del conto `da_incassare` (da solo, come richiede Postgres).
- **20261130000002** — `chiudi_pagamento_in_seguito`: colonne `nome_da_incassare`, `da_incassare_da`, `incassato_il`; `close_order_deferred` (chiude il conto senza incasso, lo può fare anche lo staff), `incassa_conto_differito` (solo titolare), `conti_da_incassare` (solo titolare). Lo staff NON vede né cambia un conto «da incassare» (regole restrittive su ordini, righe e pagamenti). Nessuno scontrino su un conto da incassare; la fattura sì.
- **20261130000003** — `il_registro_dei_conti_in_seguito`: registro permanente (chi, quando, quanto, esito), si scrive da solo, solo il titolare lo legge, non si riscrive né si cancella nemmeno da proprietario; `riepilogo_chiusure_in_seguito` per persona. Nessuna notifica.
- **20261130000004** — `i_numeri_di_cassa_seguono_l_incasso`: 10 funzioni (quadratura fiscale e per giorno, conti da documentare/fiscalizzati/in ritardo/senza quadratura, ricavi non fiscalizzati, POS in transito, numeri del mese, 12 ore dello scontrino) usano `coalesce(incassato_il, closed_at)`: i soldi stanno nel giorno dell'incasso. Per i conti normali non cambia nulla. Più `avviso_incasso_in_mese_chiuso` (avviso, non blocco). **Scelta da confermare con Alessio:** nei numeri del mese il conto segue l'incasso in tutto (conti, coperti, ricavi, food cost).
- **20261130000005** — `memo_vede_il_giorno_dell_incasso`: la vista di MEMO dei conti di sala segue il giorno dell'INCASSO come le pagine di Cassa (serata = serata di `coalesce(incassato_il, closed_at)`); colonne nuove in fondo (`incassato_il`, `serata_consumo`). Per i conti normali non cambia niente.

## Nel sito
- Sala: pulsante «Chiudi, pagamento in seguito» (nome facoltativo; se il cliente vuole la fattura, si segna prima di chiudere).
- Cassa → «Da incassare»: elenco, nome da completare, «Incassa» (contanti o carta; la caparra si propone, non si scala da sola), avviso sul mese già chiuso, riepilogo «Chi li ha chiusi».
- Elenco scontrini del giorno: comprende i conti incassati oggi.

## Su work
Copia di sicurezza, migrazioni 20261130000001, 20261130000002, 20261130000003, 20261130000004 e 20261130000005, funzione online `operazioni-atomiche` da reinstallare (due operazioni nuove: `close_order_deferred`, `incassa_conto_differito`), «Approve and deploy». Una sola release, dopo il sì scritto di Alessio.

## Ancora aperto (non in questa release)
**Sconto/omaggio all'incasso**: oggi «Incassa» offre contanti o carta; lo sconto o l'omaggio al momento dell'incasso arriva dopo.
