# Rilascio del 30/12/2026 — MEMO prepara le modifiche

Autorizzato da Alessio per iscritto il 30/12 («Rilascia subito e premi tu approve»).

## Cosa entra
- PR #621: MEMO nella chat prepara le modifiche ai dati e le mostra in una scheda;
  si scrive solo col «Sì» di Alessio. Fuori: chiavi e utenti, invii, stampe, fiscale,
  documenti riservati.
- PR #619 e #620: Casa (contanti, pensione, carta del conto corrente, bollette a rate).

## Migrazioni
- 20261230000001_memo_propone_le_modifiche (tabella memo_proposte e catalogo delle modifiche)
- 20261230000002_memo_proposte_vincoli_in_italiano (frasi delle due regole)

## Funzioni online
- memo-chat (da installare dopo le migrazioni)

## Limiti dichiarati
- MEMO con le modifiche non è stato provato dal vivo.
- Per le operazioni del gestionale i dati non vengono ricontrollati al momento del «Sì».
