# La caparra non si scrive a mano (3/12/2026)

## Migrazioni
- **20261203000001** — `la_caparra_non_si_scrive_a_mano`: `close_order_paid` e `incassa_conto_differito` rifiutano nella divisione a mano ogni mezzo diverso da contante e carta; `sistema_caparra_del_conto` blocca la riga della caparra (`for update`); un guardiano sulla tabella `order_payments` impedisce al sito e all'API di inserire, modificare o cancellare quote «caparra». Nessun cambio al sito né alle funzioni online.

## Su work
Solo con il sì scritto di Alessio: copia di sicurezza e migrazione. ⚠️ Viene dopo la 20261201000001 (sconto/omaggio, spento): `migra --fino-a 20261203000001` applica anche quella, che aggiunge solo una funzione non chiamata da work. Da decidere al momento del rilascio.
