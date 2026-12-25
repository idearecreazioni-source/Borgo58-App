# Rilascio del 25/12/2026 — pagamento a rate e «Da sistemare»

Autorizzato da Alessio per iscritto il 25/12 («Sì rilascio»).

## Cosa entra
- Fattura fornitore pagata a rate (PR #561).
- Correzione per Casa (PR #562, solo script).
- «Da sistemare», pezzi 1 e 2 di 5 (PR #563, #564).
- Punto 32 della revisione (PR #560).

## Migrazioni in produzione
- `20261224000001` la fattura pagata a rate: tabella `pagamenti_a_rate`, funzione `paga_fattura_a_rate`, aggiornate quadratura, rettifiche fiscali, costi da classificare e annullo del pagamento.
- `20261225000001` «Da sistemare»: tabella `da_sistemare` e salvataggio del promemoria.
- `20261225000002` «Da sistemare» si chiude: fatta, ignorata, riapri, elimina.

Restano indietro apposta `20261201000001` e `20261203000002` (sconto/omaggio all'incasso: escono dopo la prova col registratore).

## Funzioni online
`operazioni-atomiche` (aggiunta la voce `paga_fattura_a_rate`).

## Copia di sicurezza
`Borgo58_backup_2026-12-25_1218` (173 tabelle, 3946 righe, 91 documenti), fatta prima di applicare.

## Da sapere
- La fattura Deghi già registrata a mano non si rifà a rate (si conterebbe due volte).
- La schermata «Da sistemare» non è stata guardata su un telefono.
- Il costo extra delle rate resta «da classificare» finché non si chiede a Laura.
