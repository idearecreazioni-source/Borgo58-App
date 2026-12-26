# Rilascio del 26/12/2026 — bozze di ricetta e allergeni

Autorizzato da Alessio per iscritto il 26/12 («Sì rilascia»).

## Cosa entra
- Le bozze salvano tipo, resa, tag, stagioni e allergeni; l'errore di salvataggio è in italiano (PR #585).
- Gli allergeni non risultano «nessuno» quando non si sa: ingredienti scritti a parole o non ancora scritti (PR #585).
- Nel filtro «senza …» le ricette non confermate restano visibili, con «allergeni da confermare» (PR #586).

## Migrazioni in produzione
- `20261226000003` permesso di modifica sui sette campi delle bozze.
- `20261226000004` la vista degli allergeni conta anche gli ingredienti scritti a parole.
- `20261226000005` da verificare anche senza ingredienti; una riga cambiata li fa riconfermare.

Restano indietro apposta `20261201000001` e `20261203000002` (sconto/omaggio all'incasso: escono dopo la prova col registratore).

## Funzioni online
Nessuna.

## Da sapere
- Non ancora provato a mano da Alessio.
- Quello che era stato scritto nei campi che non si salvavano va riscritto.
- Sul menu stampato, un piatto senza ingredienti scritti ora risulta con allergeni da verificare.
