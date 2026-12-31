# La stanza di casa, passo 2: «Conti» e rate dentro work (31/12/2026)

Nel gestionale compare «Casa (privato)», solo per il proprietario della stanza:
conti, movimenti e bollette a rate, nello schema `casa_privata`. Niente
migrazioni nuove. Scontrini, foto e MEMO nella stanza non ci sono (passo 3).
Home sul PC non cambia.

## Perché si apra, due passaggi a mano (una volta sola, su ogni database)

Li fa Alessio, nel pannello Supabase del progetto.

1. Settings → API (Data API) → Exposed schemas: aggiungere `casa_privata`.
2. SQL Editor, mettendo la propria mail di accesso al posto di `LA_TUA_MAIL`:

```sql
insert into casa_privata.proprietario (user_id)
select id from auth.users where email = 'LA_TUA_MAIL';
```

Finché mancano, la voce non compare e nessuno entra.

## Limiti
- Chi amministra il database (chiave di servizio, pannello, copie) può leggere i dati.
- La prova di ripristino su Prova (`npm run prova:ripristina`) non carica le
  righe della stanza: le tabelle restano vuote (`scripts/senza-casa.mjs`).
  Il salvataggio di work le contiene. Nessun trasloco da home: si parte da zero.
- Le prove usano un finto database: la stanza vera non è ancora stata aperta.
