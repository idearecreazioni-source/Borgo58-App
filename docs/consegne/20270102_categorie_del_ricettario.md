# Categorie e sottocategorie del Ricettario gestibili dal gestionale (02/01/2027)

- Migrazioni `20261231000009` (`le_categorie_del_ricettario`), `20261231000010` (`le_categorie_due_correzioni`) e `20261231000011` (`le_categorie_parlano_italiano`). Su work con `npm run migra -- --salta 20261201000001 --salta 20261203000002 --conferma`, subito prima di «Approve and deploy»: il sito vecchio continua a leggere le categorie come testo.
- Pagina Ricettario → Categorie (solo titolare).
- «Compare nel menu e in sala» vale anche per la scelta dei piatti del giorno: «Pani e derivati» e «Finger food» non vi si scelgono più.
- La dettatura a MEMO propone ancora solo le categorie di partenza (il testo della funzione `ascolta-voce` non è cambiato). Nessuna funzione online da reinstallare.
