-- =====================================================================
-- MEMO LIBERO, PASSO L5 (1ª vista): I PREVENTIVI (30/11/2026)
-- =====================================================================
-- Piano: PIANO_MEMO_libero_21-11.md, passo L5 «catalogo piu' largo, una vista alla volta». Alessio (30/11): «parti subito».
-- Prima vista: `memo_v_preventivi`, per domande come «quanti preventivi accettati a dicembre», «quali scadono questa settimana»,
-- «quanti eventi per mese». Stessa regola della pagina: la pagina elenca TUTTI i preventivi per data dell'evento (anche le
-- versioni successive di uno stesso preventivo), e cosi' fa la vista.
--
-- 🔴 Cosa NON c'e' (di proposito):
--   · telefono, email e note del cliente (scelta del piano del 21/11: la chat non ne ha bisogno);
--   · i costi (costo del cibo, obiettivo di food cost, quando e' stato rilevato): sono un calcolo della pagina e non una regola
--     semplice da ripetere in una vista; per «quanto costa un piatto» c'e' gia' la lettura fissa dei costi;
--   · le righe del preventivo (piatti e prezzi): arrivano in un passo a parte, se servono, con la loro regola;
--   · l'id vero (resta `riga_id`, che la porta non mostra).
--   Il prezzo a persona concordato a mano (`prezzo_a_persona_scavalcato`) c'e': e' il prezzo promesso al cliente.
--
-- Cosa cambia in `memo_catalogo()`: la colonna di data di ogni vista non e' piu' scritta in un elenco dentro la funzione, ma sulla
-- colonna stessa (commento «memo:data»). Cosi' le viste del passo L5 che seguono non riscrivono piu' la funzione. Le otto viste di
-- prima mantengono la loro colonna (l'elenco resta come riserva).
-- Nessun permesso cambiato per nessun altro: la vista nuova segue la regola della L1 (solo `memo_lettore`).
-- =====================================================================

create or replace view memo_lettura.memo_v_preventivi with (security_invoker = false) as
select p.id                                                  as riga_id,
       p.cliente_nome                                        as cliente,
       p.data_evento                                         as data_evento,
       p.ora_evento                                          as ora_evento,
       p.persone                                             as persone,
       p.stato                                               as stato,
       p.valido_fino_al                                      as valido_fino_al,
       p.accettato_il                                        as accettato_il,
       p.prezzo_a_persona_scavalcato                         as prezzo_a_persona_concordato,
       (p.reservation_id is not null)                        as ha_prenotazione,
       (p.versione_di is not null)                           as e_versione_successiva,
       exists (select 1 from public.preventivi s where s.versione_di = p.id) as ha_versioni_successive,
       (select count(*) from public.preventivo_righe r where r.preventivo_id = p.id)::integer as righe,
       p.created_at                                          as creato_il,
       p.updated_at                                          as aggiornato_il
  from public.preventivi p;
comment on view memo_lettura.memo_v_preventivi is
  'I preventivi degli eventi, uno per riga (come la pagina: anche le versioni successive). Senza telefono, email, note del cliente e senza costi. prezzo_a_persona_concordato = prezzo promesso al cliente a mano, se c''e''.';
comment on column memo_lettura.memo_v_preventivi.data_evento is 'memo:data';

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
-- Il catalogo: la colonna di data si legge dal commento «memo:data» della colonna (con l'elenco di prima come riserva)
-- ---------------------------------------------------------------------
-- rete-guardie: memo_catalogo — la colonna di data di una vista si legge dal commento della colonna invece che da un elenco scritto nella funzione; stessa uscita per le viste di prima
create or replace function public.memo_catalogo()
returns jsonb
language plpgsql
stable
set search_path = pg_catalog, pg_temp
as $fn$
declare
  v_out jsonb := '{}'::jsonb;
  r record;
  v_nome text;
  v_data text;
  v_cols jsonb;
begin
  if not (select public.is_titolare()) then
    raise exception 'MEMO: il catalogo e'' del titolare.';
  end if;
  for r in
    select c.oid, c.relname, obj_description(c.oid, 'pg_class') as descrizione
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'memo_lettura' and c.relkind = 'v' and c.relname like 'memo\_v\_%'
     order by c.relname
  loop
    v_nome := substr(r.relname, 8);
    -- La colonna che dice QUANDO: l'intervallo di date si applica a lei. Prima la dichiara la colonna stessa (commento
    -- «memo:data»); per le otto viste della L1 resta l'elenco di prima. Le anagrafiche non ne hanno.
    select a.attname::text into v_data
      from pg_attribute a
     where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
       and col_description(r.oid, a.attnum) = 'memo:data'
     order by a.attnum limit 1;
    v_data := coalesce(v_data, case v_nome
      when 'conti_sala' then 'serata'
      when 'incassi_giornalieri' then 'serata'
      when 'prenotazioni' then 'data_prenotazione'
      when 'fatture_fornitori' then 'data_fattura'
      when 'ho_pagato_io' then 'pagata_il'
      when 'prestiti' then 'ricevuto_il'
      when 'assenze_personale' then 'dal'
      when 'posta' then 'ricevuta_il'
      else null
    end);
    select jsonb_object_agg(a.attname,
             case format_type(a.atttypid, null)
               when 'date' then 'data'
               when 'timestamp with time zone' then 'istante'
               when 'time without time zone' then 'ora'
               when 'integer' then 'intero'
               when 'smallint' then 'intero'
               when 'bigint' then 'intero'
               when 'numeric' then 'numero'
               when 'double precision' then 'numero'
               when 'real' then 'numero'
               when 'boolean' then 'si_no'
               when 'text' then 'testo'
               when 'character varying' then 'testo'
               when 'character' then 'testo'
               else 'altro'
             end)
      into v_cols
      from pg_attribute a
     where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
       and a.attname <> 'riga_id';
    v_out := v_out || jsonb_build_object(v_nome, jsonb_build_object(
      'descrizione', r.descrizione, 'colonna_data', v_data, 'colonne', coalesce(v_cols, '{}'::jsonb)));
  end loop;
  return jsonb_build_object('viste', v_out);
end;
$fn$;
comment on function public.memo_catalogo() is
  'Il catalogo di cio'' che MEMO puo'' interrogare: viste memo_lettura.memo_v_*, le loro colonne con il tipo, e la colonna di data per cui l''intervallo e'' obbligatorio (dichiarata dal commento «memo:data» della colonna). Solo il titolare. riga_id (l''id vero) non c''e'' (30/11/2026).';
revoke all on function public.memo_catalogo() from public, anon, authenticated;
grant execute on function public.memo_catalogo() to authenticated;

-- ---------------------------------------------------------------------
-- Verifica (su dati finti, poi tutto torna com'era)
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_tit  uuid;
  v_p1   uuid;
  v_p2   uuid;
  v_r    jsonb;
  v_n    integer;
  v_cat  jsonb;
  v_ids  text[];
  v_ent  uuid;
begin
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then
    raise notice 'Verifica: nessun titolare in questo database, le prove sono state saltate.';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  -- (1) il catalogo: la vista nuova ha la sua data, le otto di prima non sono cambiate, niente riga_id
  v_cat := public.memo_catalogo();
  if (v_cat -> 'viste' -> 'preventivi' ->> 'colonna_data') is distinct from 'data_evento' then
    raise exception 'VERIFICA (1): la colonna di data dei preventivi non e'' data_evento.'; end if;
  if (v_cat -> 'viste' -> 'conti_sala' ->> 'colonna_data') is distinct from 'serata'
     or (v_cat -> 'viste' -> 'posta' ->> 'colonna_data') is distinct from 'ricevuta_il'
     or (v_cat -> 'viste' -> 'assenze_personale' ->> 'colonna_data') is distinct from 'dal'
     or (v_cat -> 'viste' -> 'personale' ->> 'colonna_data') is not null then
    raise exception 'VERIFICA (1): le viste di prima hanno cambiato la colonna di data.'; end if;
  if v_cat::text like '%riga_id%' then raise exception 'VERIFICA (1): il catalogo mostra riga_id.'; end if;
  if (v_cat -> 'viste' -> 'preventivi' -> 'colonne') ?| array['cliente_telefono', 'cliente_email', 'note', 'costo_cibo', 'costo_rilevato_il', 'food_cost_obiettivo_percento', 'customer_id', 'entity_id', 'accettato_da'] then
    raise exception 'VERIFICA (1): la vista dei preventivi mostra una colonna riservata.'; end if;

  select id into v_ent from entities where entity_type = 'srls' limit 1;
  if v_ent is null then
    raise notice 'Verifica: nessuna societa'' in questo database, le prove sui preventivi finti sono state saltate.';
    perform set_config('request.jwt.claims', null, true);
    return;
  end if;

  -- (2) due preventivi finti (nel 1995) e la vista che li racconta come la tabella
  insert into preventivi (entity_id, cliente_nome, cliente_telefono, cliente_email, data_evento, persone, stato, note, costo_cibo, valido_fino_al)
  values (v_ent, 'ZZ verifica preventivo A', '0000', 'zz@esempio.it', date '1995-12-10', 20, 'inviato', 'NOTA SEGRETA', 123.45, date '1995-12-01')
  returning id into v_p1;
  insert into preventivi (entity_id, cliente_nome, data_evento, persone, stato, versione_di, prezzo_a_persona_scavalcato)
  values (v_ent, 'ZZ verifica preventivo A', date '1995-12-11', 22, 'inviato', v_p1, 55) returning id into v_p2;

  select count(*) into v_n from memo_lettura.memo_v_preventivi where cliente like 'ZZ verifica%';
  if v_n <> 2 then raise exception 'VERIFICA (2): la vista doveva mostrare 2 preventivi finti, ne mostra %.', v_n; end if;
  if (select ha_versioni_successive from memo_lettura.memo_v_preventivi where riga_id = v_p1) is not true
     or (select e_versione_successiva from memo_lettura.memo_v_preventivi where riga_id = v_p2) is not true
     or (select prezzo_a_persona_concordato from memo_lettura.memo_v_preventivi where riga_id = v_p2) is distinct from 55 then
    raise exception 'VERIFICA (3): le versioni o il prezzo concordato non tornano.'; end if;

  -- (3) la porta: obbliga l'intervallo di date, filtra, conta come la tabella; i dati riservati non escono
  v_r := public.memo_interroga(jsonb_build_object('vista', 'preventivi', 'dal', '1995-12-01', 'al', '1995-12-31',
           'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'), jsonb_build_object('fn', 'somma', 'colonna', 'persone'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'conta')::integer is distinct from 2 or (v_r -> 'righe' -> 0 ->> 'somma_persone')::numeric is distinct from 42 then
    raise exception 'VERIFICA (4): la porta non conta come la tabella: %', v_r; end if;
  v_r := public.memo_interroga(jsonb_build_object('vista', 'preventivi', 'dal', '1995-12-01', 'al', '1995-12-31'));
  reset role;
  if v_r::text ilike '%NOTA SEGRETA%' or v_r::text like '%0000%' or v_r::text ilike '%zz@esempio%' or v_r::text like '%123.45%' then
    raise exception 'VERIFICA (5): un dato riservato del preventivo e'' uscito dalla porta.'; end if;
  begin
    perform public.memo_interroga(jsonb_build_object('vista', 'preventivi'));
    reset role;
    raise exception 'VERIFICA (6): senza intervallo di date la porta doveva rifiutare.';
  exception when others then
    reset role;
    if sqlerrm like 'VERIFICA%' then raise; end if;
  end;
  begin
    perform public.memo_interroga(jsonb_build_object('vista', 'preventivi', 'dal', '1995-12-01', 'al', '1995-12-31', 'colonne', jsonb_build_array('cliente_telefono')));
    reset role;
    raise exception 'VERIFICA (7): la colonna del telefono doveva essere rifiutata.';
  exception when others then
    reset role;
    if sqlerrm like 'VERIFICA%' then raise; end if;
  end;

  -- (4) il ruolo di lettura non vede la tabella, vede la vista
  set local role memo_lettore;
  begin
    perform 1 from public.preventivi limit 1;
    reset role;
    raise exception 'VERIFICA (8): memo_lettore ha letto la tabella dei preventivi.';
  exception when insufficient_privilege then
    reset role;
  end;

  perform set_config('request.jwt.claims', null, true);
  v_ids := array[v_p1::text, v_p2::text];
  delete from preventivi where id = v_p2;
  delete from preventivi where id = v_p1;
  delete from deleted_records where record_id = any(v_ids);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della vista dei preventivi di MEMO');
  raise notice 'verifica: la vista dei preventivi e'' pulita, la porta la interroga e i dati riservati non escono';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000010', 'memo_l5_vista_preventivi') on conflict (version) do nothing;
