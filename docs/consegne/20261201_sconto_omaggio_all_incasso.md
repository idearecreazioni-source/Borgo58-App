# Sconto e omaggio all'incasso di un conto «da incassare» — database (1/12/2026)

Piano: `PIANO_Sconto_omaggio_all_incasso_01-12.md` (Ricerche attrezzatura). Decisioni di Alessio del 2/12: contanti/carta sulla parte incassata e pagamenti misti sì; scontrino scontato da fare dal gestionale (C2, non in questa PR); **C1 resta fermo su work e esce insieme a C2, dopo la prova sul registratore vero (gennaio 2027)**.

## Migrazioni
- **20261201000001** — `sconto_omaggio_all_incasso`: funzione NUOVA `incassa_conto_differito_con_sconto_omaggio` (solo titolare, conto «da incassare» bloccato con `for update`). Fa come la Sala: causale obbligatoria di tipo sconto/omaggio, totale a schermo confrontato, riga in `discounts_gifts`, costo ingredienti, stato finale «omaggiato» o «chiuso». NON scarica di nuovo il magazzino e NON riscrive l'ora di chiusura (scrive `incassato_il`). Rifiuta un conto con documento fiscale o fattura in bozza, uno sconto a zero, una divisione con mezzi diversi da contante/carta. La caparra passa da `sistema_caparra_del_conto`. Nessuna funzione esistente riscritta, nessun accesso ad anon.

## Nel sito (stessa PR, solo collegamento)
- Operazione nuova nel corridoio `operazioni-atomiche`, frase in `operazioni.js`, `incassaContoDifferitoConSconto` in `orders.js`.

## Su work
**NIENTE finché non c'è la prova sul registratore vero (gennaio 2027).** Poi: copia di sicurezza, questa migrazione, funzione online `operazioni-atomiche` (prima del sito), sito, «Approve and deploy», con un sì scritto di Alessio. Su Prova: solo col turno della chat madre.
