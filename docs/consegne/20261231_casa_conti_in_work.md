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
- La copia di work su Prova (`scripts/prova-copia.mjs`) porta anche la stanza:
  da decidere prima del trasloco dei dati veri (passo 4).
- Le prove usano un finto database: la stanza vera non è ancora stata aperta.
