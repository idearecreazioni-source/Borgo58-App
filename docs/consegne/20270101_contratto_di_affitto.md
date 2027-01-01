# Contratto di affitto, tipo di documento in Prima nota (01/01/2027)

Richiesta di Alessio: l'affitto a un privato senza partita IVA ha contratto registrato e bonifico; la ricevuta è facoltativa.

- Due migrazioni: `20261231000006` (`contratto_e_ricevuta`) aggiunge il valore a `cash_document_type` e aggiorna il commento della colonna; `20261231000007` (`il_contratto_di_affitto`) lo rinomina in `contratto_di_affitto`. Da applicare su work con `npm run migra -- --salta 20261201000001 --salta 20261203000002 --conferma`.
- `CASH_DOCUMENT_TYPES`: voce «Contratto di affitto», in Prima nota e nei movimenti della banca.
- Vale come documentato senza altre modifiche (`tipo_documento <> 'non_documentato'`).
- Non offerto in «Da collocare» né nella dettatura a MEMO (elenchi ristretti a fattura, scontrino, non documentato): l'affitto si registra da Prima nota o dai movimenti della banca.
- Nessuna funzione online da reinstallare.
