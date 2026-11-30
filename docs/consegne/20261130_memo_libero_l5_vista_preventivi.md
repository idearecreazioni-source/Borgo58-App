# MEMO libero, passo L5 — prima vista: i preventivi (30/11/2026)

Alessio (30/11): «parti subito con la L5 su slave e Prova». Una vista alla volta; questa è la prima.

## Migrazione 20261130000010
- **`memo_v_preventivi`**: un preventivo per riga, **come la pagina** (tutti, anche le versioni successive). Colonne: cliente, data e ora evento, persone, stato, valido fino al, accettato il, prezzo a persona concordato a mano, ha prenotazione, è versione successiva, ha versioni successive, numero righe, creato/aggiornato.
- **Non ci sono**: telefono, email e note del cliente; i costi (costo del cibo, obiettivo food cost); le righe del preventivo (piatti e prezzi); id veri.
- **Il catalogo** (`memo_catalogo`) ora legge la colonna di data dal commento `memo:data` della colonna: le viste L5 che seguono non riscrivono più la funzione. Le otto viste di prima restano com'erano (elenco di riserva, provato).
- Permessi come la L1: solo `memo_lettore`.
- MEMO lo sa: le istruzioni citano «preventivi degli eventi» tra i temi della lettura libera.

## Prove
- Su Prova, nel blocco di verifica: due preventivi finti (con telefono, email, nota e costo) → la vista li mostra, la porta li conta come la tabella, **nessun dato riservato esce**, senza intervallo di date la porta rifiuta, la colonna del telefono è rifiutata, `memo_lettore` non legge la tabella; zero residui.
- Chat vera su Prova: «quanti preventivi ho, per stato?» → 3 (accettato 1, inviato 1, rifiutato 1) come la tabella, con [Q1].
- 5 prove veloci sulla forma.

## Su work (release B, solo con il sì scritto di Alessio)
Copia di sicurezza → migrazione 20261130000010 (dopo la 0006…0009) → funzione `memo-chat` (nuova frase nelle istruzioni). Nessun «Approve».

## Prossime viste della L5
HACCP dettaglio, scontrini, chiusure Z, prima nota: una alla volta, ognuna con la sua regola della pagina.

---

# Seconda vista: i conteggi di cassa (30/11/2026)

Alessio ha scelto «chiusure Z». **Le chiusure Z non sono un elenco nel database**: Z e scontrino passano dal ponte delle stampanti (`lavori_stampa`, risultato in un blocco che dipende dal registratore) e non c'è una tabella di chiusure con i totali; costruire una vista senza dati veri sarebbe indovinare. La parte di «chiusura» che il database ha davvero, con la sua regola e la sua pagina, è il **conteggio di cassa di fine giornata** (`conteggi_cassa`). Si parte da lì; le Z vere si guardano con i dati di work.

## Migrazione 20261130000011
`memo_v_conteggi_cassa`: società, giorno, teorico (fotografato quel giorno, mai ricalcolato), contato, differenza, «non quadrava», conti da fiscalizzare, registrato il. **Senza** nota, chi ha contato, movimento di prima nota, id della società. Data dichiarata sulla colonna (`memo:data`): nessuna funzione riscritta. Provata su Prova (conta come la tabella, «quante volte non quadrava», la nota non esce, senza date la porta rifiuta, la tabella resta chiusa, zero residui).

## Su work (release B)
Copia → migrazioni 0006…0011 → funzione `memo-chat`. Solo con il sì scritto di Alessio, nessun «Approve».

---

# Terza vista: l'HACCP (30/11/2026)

**Migrazione 20261130000012** — `memo_v_haccp`: i cinque registri (temperature, non conformità, ricevimento merci, pulizie, disinfestazione) in un solo elenco, con la stessa regola della lettura fissa `memo_leggi_haccp` (che segue le pagine). Colonne: registro, quando (istante, in ora di Roma), cosa, temperatura, minimo, massimo, conforme, risolta, risolta il, descrizione, rimedio, nota. **Senza** chi ha eseguito la disinfestazione, il fornitore, gli id veri.
- La vista della pagina delle temperature (`v_haccp_temperature_logs`) è «security_invoker» e il ruolo di sola lettura non può leggerla: la stessa unione e la stessa regola del «conforme» sono ripetute dentro la vista; la verifica confronta con la vista della pagina.
- Verifica su Prova: la vista ha **lo stesso numero di righe della lettura fissa**, le temperature fuori soglia sono quelle della pagina, una non conformità finta aperta viene trovata dalla porta con il suo periodo, senza date la porta rifiuta, la tabella resta chiusa, zero residui.
- La lettura fissa resta (ultime 50, senza date): la vista serve per periodi, conti e filtri.

**Su work (release B):** copia → migrazioni 0006…0012 → funzione `memo-chat`. Solo con il sì scritto di Alessio, nessun «Approve».

---

# Quarta vista: la prima nota (30/11/2026)

**Migrazione 20261130000013** — `memo_v_prima_nota`: un movimento per riga, come la lettura fissa `memo_leggi_cassa`: soggetto (società o tasca), data, verso, importo, **importo con segno (entrata meno uscita, la regola con cui la lettura fissa calcola il totale)**, causale, descrizione, mezzo, è investimento, versamento del socio, registrato il. **Senza**: codice fiscale e regione del raccoglitore, note, riferimenti del pagamento e del documento, collegamenti con fatture/prestiti/prenotazioni/conti, id.
- ⚠️ **La somma di un periodo non è il saldo**: il saldo vero è `saldo_tesoreria`, nella lettura fissa. Lo dice la descrizione della vista.
- Verifica su Prova: la vista conta e somma **come la tabella soggetto per soggetto**, due movimenti finti con codice fiscale, nota e riferimento: la porta li conta (2, somma con segno 70) e non li mostra; senza date la porta rifiuta; la tabella resta chiusa; zero residui.

**Su work (release B):** copia → migrazioni 0006…0013 → funzione `memo-chat`. Solo con il sì scritto di Alessio, nessun «Approve».
