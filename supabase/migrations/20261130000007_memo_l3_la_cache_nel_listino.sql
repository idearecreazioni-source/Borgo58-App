-- =====================================================================
-- MEMO LIBERO, PASSO L3: LA CACHE DI SONNET 5.5 NEL LISTINO (30/11/2026)
-- =====================================================================
-- Piano: PIANO_MEMO_libero_21-11.md (strada B). Con la L3 la chat di MEMO passa a Sonnet 5.5 e usa la porta `memo_interroga`.
--
-- Il listino (`costo_modello_ai`) ha dal 25/10/2026 due colonne per la cache dei prompt (`cache_lettura_volte`,
-- `cache_scrittura_volte`: quante volte il prezzo d'ingresso costa un token riletto o scritto nella cache). La chat di MEMO pero'
-- NON le leggeva: contava ogni token di cache con due numeri scritti nel codice (0,10 e 1,25), uguali per tutti i modelli.
-- Dal passo L3 la funzione online li legge da qui, per modello.
--
-- 🔴 Per Sonnet 5.5 la lettura dalla cache costa 0,05 volte il prezzo d'ingresso, non 0,10: con 0,10 il costo risulterebbe
--    sovrastimato (prudente, ma il conto vero e il tetto non coinciderebbero). Questa migrazione corregge SOLO quella riga.
--    Dove il fattore mancasse, la funzione usa il valore piu' alto (0,10): mai un costo sotto il vero.
--
-- Cosa fa: una riga del listino (`claude-sonnet-5-5`, lettura 0,05). Nessuna colonna nuova, nessuna funzione riscritta, nessun
-- permesso cambiato. Gli altri modelli restano come sono. Idempotente.
-- =====================================================================

update costo_modello_ai
   set cache_lettura_volte = 0.050,
       nota = case when coalesce(nota, '') like '%Cache: lettura a 0,05%' then nota
                   else coalesce(nota, '') || ' Cache: lettura a 0,05 volte l''ingresso (30/11/2026).' end,
       aggiornato_il = now()
 where modello = 'claude-sonnet-5-5'
   and cache_lettura_volte is distinct from 0.050;

do $verifica$
declare
  v_lettura numeric;
  v_scrittura numeric;
  v_in numeric;
  v_out numeric;
begin
  select cache_lettura_volte, cache_scrittura_volte, euro_milione_in, euro_milione_out
    into v_lettura, v_scrittura, v_in, v_out
    from costo_modello_ai where modello = 'claude-sonnet-5-5';
  if v_in is null then
    raise exception 'VERIFICA: manca la riga di claude-sonnet-5-5 nel listino (la scrive la migrazione 20261120000001): MEMO si fermerebbe.';
  end if;
  if v_lettura <> 0.05 or v_scrittura <> 1.25 then
    raise exception 'VERIFICA: Sonnet 5.5 doveva avere lettura 0,05 e scrittura 1,25, ha % e %.', v_lettura, v_scrittura;
  end if;
  -- (i prezzi e gli altri modelli non si controllano: non sono cio' che questa migrazione cambia, e un ritocco al listino
  --  non deve fermare la coda delle migrazioni)
  if v_out is null then
    raise exception 'VERIFICA: Sonnet 5.5 non ha il prezzo d''uscita.';
  end if;
end
$verifica$;

insert into applied_migrations (version, name)
values ('20261130000007', 'memo_l3_la_cache_nel_listino') on conflict (version) do nothing;
