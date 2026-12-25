# Rilascio del 25/12/2026 (secondo): «Da sistemare» 3-5

## Che cosa cambia per chi usa il gestionale
- **Sistema con MEMO** (PR 567): da un promemoria si apre MEMO voce o MEMO foto, con le conferme di sempre.
- **Materiale ritirato e non pagato** (PR 568): si segna dal promemoria; non muove cassa né costi.
- **Materiale e fattura finale** (PR 569): si collega a mano alla fattura fornitore e si vede ritirato, fatturato e differenza.

## Migrazioni
- `20261225000003_materiali_ritirati.sql`
- `20261225000004_materiali_ritocchi.sql`
- `20261225000005_materiali_e_fattura_finale.sql`

Restano fuori, come prima, `20261201000001` e `20261203000002` (sconto/omaggio).

## Funzioni online
- `operazioni-atomiche` (due operazioni nuove: segnare e togliere il materiale).

## Da sapere
- Le schermate del materiale non sono mai state guardate su un telefono.
- «Sistema con MEMO» non è mai stato provato con il modello vero.
