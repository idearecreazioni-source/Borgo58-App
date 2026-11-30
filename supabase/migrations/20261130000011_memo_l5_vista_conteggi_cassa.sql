-- =====================================================================
-- MEMO LIBERO, PASSO L5 (2ª vista): I CONTEGGI DI CASSA (30/11/2026)
-- =====================================================================
-- Alessio (30/11) ha scelto «chiusure Z» come seconda vista. ⚠️ MA LE CHIUSURE Z NON SONO UN ELENCO NEL DATABASE: la Z e lo
-- scontrino passano dal ponte delle stampanti (`lavori_stampa`, dove il risultato e' un blocco strutturato che dipende dal
-- registratore) e non c'e' una tabella di chiusure con i totali. Costruire una vista su quel blocco senza vedere dati veri sarebbe
-- indovinare. La parte di «chiusura» che il database ha davvero, con una sua regola e una sua pagina, e' il CONTEGGIO DI CASSA
-- di fine giornata (`conteggi_cassa`): teorico, contato e differenza. Si parte da li'; le Z vere si guardano con i dati di work.
--
-- `memo_v_conteggi_cassa`: un conteggio per riga, come la pagina (che li elenca per data, dal piu' recente). Per domande come
-- «che differenze di cassa ho avuto a novembre», «quante volte non quadrava», «il contato medio».
-- 🔴 Cosa NON c'e': la nota scritta a mano, chi ha contato, il collegamento al movimento di prima nota, l'id vero della societa'.
-- Il teorico e' quello FOTOGRAFATO al momento del conteggio (mai ricalcolato), come nella pagina.
-- La colonna di data si dichiara sulla colonna (commento «memo:data»), come per i preventivi: nessuna funzione riscritta.
-- =====================================================================

create or replace view memo_lettura.memo_v_conteggi_cassa with (security_invoker = false) as
select k.id                       as riga_id,
       e.name                     as societa,
       k.contato_il               as contato_il,
       k.teorico                  as teorico,
       k.contato                  as contato,
       k.differenza               as differenza,
       (k.differenza <> 0)        as non_quadrava,
       k.conti_da_fiscalizzare    as conti_da_fiscalizzare,
       k.created_at               as registrato_il
  from public.conteggi_cassa k
  join public.entities e on e.id = k.entity_id;
comment on view memo_lettura.memo_v_conteggi_cassa is
  'I conteggi di cassa di fine giornata, uno per riga: teorico (fotografato quel giorno), contato e differenza. Senza la nota, senza chi ha contato.';
comment on column memo_lettura.memo_v_conteggi_cassa.contato_il is 'memo:data';

-- i permessi come nella L1: solo memo_lettore, niente per nessun altro
do $permessi$
declare v record;
begin
  for v in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'memo_lettura' and c.relkind = 'v' loop
    execute format('revoke all on memo_lettura.%I from public, anon, authenticated, service_role', v.relname);
    execute format('grant select on memo_lettura.%I to memo_lettore', v.relname);
  end loop;
end $permessi$;

-- ---------------------------------------------------------------------
-- Verifica (su dati finti, poi tutto torna com'era)
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_tit  uuid;
  v_ent  uuid;
  v_k    uuid;
  v_k2   uuid;
  v_r    jsonb;
  v_cat  jsonb;
begin
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  if v_tit is null or v_ent is null then
    raise notice 'Verifica: manca un titolare o una societa'' in questo database, le prove sono state saltate.';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  v_cat := public.memo_catalogo();
  if (v_cat -> 'viste' -> 'conteggi_cassa' ->> 'colonna_data') is distinct from 'contato_il' then
    raise exception 'VERIFICA (1): la colonna di data dei conteggi di cassa non e'' contato_il.'; end if;
  if (v_cat -> 'viste' -> 'conteggi_cassa' -> 'colonne') ?| array['nota', 'contato_da', 'movimento_id', 'entity_id'] then
    raise exception 'VERIFICA (1): la vista mostra una colonna riservata.'; end if;
  if (v_cat -> 'viste' -> 'preventivi' ->> 'colonna_data') is distinct from 'data_evento'
     or (v_cat -> 'viste' -> 'conti_sala' ->> 'colonna_data') is distinct from 'serata' then
    raise exception 'VERIFICA (1): il catalogo delle viste di prima e'' cambiato.'; end if;

  insert into conteggi_cassa (entity_id, contato_il, teorico, contato, differenza, nota)
  values (v_ent, date '1995-12-05', 100.00, 98.50, -1.50, 'NOTA SEGRETA') returning id into v_k;
  insert into conteggi_cassa (entity_id, contato_il, teorico, contato, differenza)
  values (v_ent, date '1995-12-06', 200.00, 200.00, 0) returning id into v_k2;

  v_r := public.memo_interroga(jsonb_build_object('vista', 'conteggi_cassa', 'dal', '1995-12-01', 'al', '1995-12-31',
           'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'), jsonb_build_object('fn', 'somma', 'colonna', 'differenza'),
                                       jsonb_build_object('fn', 'somma', 'colonna', 'contato'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'conta')::integer is distinct from 2
     or (v_r -> 'righe' -> 0 ->> 'somma_differenza')::numeric is distinct from -1.50
     or (v_r -> 'righe' -> 0 ->> 'somma_contato')::numeric is distinct from 298.50 then
    raise exception 'VERIFICA (2): la porta non conta come la tabella: %', v_r; end if;
  -- quante volte non quadrava
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conteggi_cassa', 'dal', '1995-12-01', 'al', '1995-12-31',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'non_quadrava', 'op', '=', 'valore', true)),
           'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'conta')::integer is distinct from 1 then
    raise exception 'VERIFICA (3): le volte che non quadrava non sono 1: %', v_r; end if;
  -- niente dati riservati
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conteggi_cassa', 'dal', '1995-12-01', 'al', '1995-12-31'));
  reset role;
  if v_r::text ilike '%NOTA SEGRETA%' then raise exception 'VERIFICA (4): la nota e'' uscita dalla porta.'; end if;
  begin
    perform public.memo_interroga(jsonb_build_object('vista', 'conteggi_cassa'));
    reset role;
    raise exception 'VERIFICA (5): senza intervallo di date la porta doveva rifiutare.';
  exception when others then
    reset role;
    if sqlerrm like 'VERIFICA%' then raise; end if;
  end;
  set local role memo_lettore;
  begin
    perform 1 from public.conteggi_cassa limit 1;
    reset role;
    raise exception 'VERIFICA (6): memo_lettore ha letto la tabella dei conteggi.';
  exception when insufficient_privilege then
    reset role;
  end;

  perform set_config('request.jwt.claims', null, true);
  delete from conteggi_cassa where contato_il between date '1995-12-01' and date '1995-12-31' and entity_id = v_ent;
  delete from deleted_records where record_id in (v_k::text, v_k2::text);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della vista dei conteggi di cassa di MEMO');
  raise notice 'verifica: la vista dei conteggi di cassa e'' pulita, la porta la interroga e la nota non esce';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000011', 'memo_l5_vista_conteggi_cassa') on conflict (version) do nothing;
