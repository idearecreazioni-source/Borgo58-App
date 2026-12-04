# Sconto o omaggio va detto (3/12/2026)

## Migrazioni
- **20261203000002** — `sconto_o_omaggio_va_detto`: la funzione dello sconto all'incasso rifiuta una chiamata che non dice se è un omaggio. Nessun cambio al sito né alle funzioni online.

## Su work
**NIENTE**, come la 20261201000001: finché lo sconto è fermo si saltano tutte e due.
`npm run migra -- --salta 20261201000001 --salta 20261203000002 --conferma`
(questo applica anche la 20261203000001, la caparra). La 20261203000002 si ferma da sola se manca la 20261201000001.
