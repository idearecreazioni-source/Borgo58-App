# Promemoria caparra — pulsante, foglio A4 e funzione del database (29/11/2026)

Piano approvato da Alessio il 29/11 (`PIANO_Promemoria_caparra_29-11.md` in Ricerche attrezzatura).

## Migrazione
- **20261129000001** — `il_promemoria_della_caparra`: la funzione `promemoria_caparra(preventivo_id)`. Sola lettura, solo titolare, nessun costo. Dà al foglio cliente, data, persone, menu, totale, caparra, «registrata il» e residuo. Se non c'è nulla da stampare risponde `pronto = false` con un motivo (preventivo non accettato, nessuna caparra, caparra usata o tenuta, prezzo mancante o zero, caparra oltre il totale, evento annullato): vuoto non è zero. Usa l'ultima versione accettata dell'evento. Verifica dentro la migrazione (11 casi, nessun residuo).

## Nel sito
- Preventivo, vista «Per il cliente»: pulsante «Stampa promemoria caparra», anteprima con il testo «cosa è stato accordato» modificabile, foglio A4 a due pagine identiche (cliente e titolare) con spazio per timbro e firma. Non scrive niente, non muove la cassa. La stampa normale del preventivo non cambia.
- Preconto con meno carta: in cima solo «BORGO 58», in fondo piccola la dicitura «Documento non fiscale».
- Ripristino di Prova (solo script): rimette le regole dei file del deposito documenti. Nessun effetto sul sito.

## Su work
Copia di sicurezza, migrazione 20261129000001, «Approve and deploy». Nessuna funzione online da reinstallare.
