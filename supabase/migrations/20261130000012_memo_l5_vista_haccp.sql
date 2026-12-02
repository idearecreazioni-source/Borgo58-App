-- =====================================================================
-- MEMO LIBERO, PASSO L5 (3ª vista): L'HACCP (30/11/2026)
-- =====================================================================
-- Terza vista del catalogo largo. `memo_v_haccp` mette in UN elenco i cinque registri HACCP, con la STESSA regola della lettura
-- fissa `memo_leggi_haccp` (che segue le pagine): temperature (la stessa unione e la stessa regola del «conforme» della vista `v_haccp_temperature_logs`, che
-- e' «security_invoker» e quindi non la puo' leggere il ruolo di sola lettura: la regola si ripete qui e la verifica la confronta), non conformita', ricevimento merci, pulizie, disinfestazione. Per domande come «quante temperature
-- fuori soglia a novembre», «quali non conformita' sono ancora aperte», «quante volte ho fatto le pulizie».
-- La lettura fissa resta (si legge senza date, le ultime 50 voci): questa serve per periodi, conti e filtri.
--
-- Colonne uguali per tutti i registri (quelle che non valgono per un registro restano vuote): registro, quando, cosa, temperatura,
-- minimo, massimo, conforme, risolta, risolta il, descrizione, rimedio, nota.
-- 🔴 Cosa NON c'e': gli id veri (resta `riga_id`), chi ha eseguito la disinfestazione (un nome di persona o di ditta), il
--    fornitore dei ricevimenti merci (l'id).
-- La colonna di data (`quando`, un istante: la porta lo legge in ora di Roma) si dichiara sulla colonna (commento «memo:data»):
-- nessuna funzione riscritta.
-- =====================================================================

create or replace view memo_lettura.memo_v_haccp with (security_invoker = false) as
  select t.id                       as riga_id,
         'temperature'::text        as registro,
         t.recorded_at              as quando,
         e.name::text               as cosa,
         t.recorded_temp_c          as temperatura,
         e.target_min_c             as minimo,
         e.target_max_c             as massimo,
         (e.target_min_c is not null and e.target_max_c is not null
           and t.recorded_temp_c >= e.target_min_c and t.recorded_temp_c <= e.target_max_c) as conforme,
         null::boolean              as risolta,
         null::timestamptz          as risolta_il,
         null::text                 as descrizione,
         t.corrective_action::text  as rimedio,
         t.note::text               as nota
    from public.haccp_temperature_logs t join public.haccp_equipment e on e.id = t.equipment_id
  union all
  select n.id, 'non conformita', n.detected_at, n.category::text, null::numeric, null::numeric, null::numeric,
         null::boolean, n.resolved, n.resolved_at, n.description::text, n.corrective_action::text, n.note::text
    from public.haccp_non_conformities n
  union all
  select g.id, 'ricevimento merci', g.received_at, g.product_description::text, g.temperature_c, null::numeric, null::numeric,
         g.conformity, null::boolean, null::timestamptz, case when g.packaging_ok then null else 'imballo non integro' end,
         null::text, g.note::text
    from public.haccp_goods_receiving g
  union all
  select l.id, 'pulizie', l.completed_at, tk.name::text, null::numeric, null::numeric, null::numeric,
         null::boolean, null::boolean, null::timestamptz, tk.area::text, null::text, l.note::text
    from public.haccp_cleaning_logs l join public.haccp_cleaning_tasks tk on tk.id = l.task_id
  union all
  select p.id, 'disinfestazione', p.performed_at, p.type::text, null::numeric, null::numeric, null::numeric,
         null::boolean, null::boolean, null::timestamptz, p.findings::text, null::text, p.note::text
    from public.haccp_pest_control_logs p;
comment on view memo_lettura.memo_v_haccp is
  'I cinque registri HACCP in un elenco (temperature, non conformita'', ricevimento merci, pulizie, disinfestazione), come la lettura fissa di MEMO e le pagine. Le colonne che non valgono per un registro sono vuote. Senza chi ha eseguito la disinfestazione e senza il fornitore.';
comment on column memo_lettura.memo_v_haccp.quando is 'memo:data';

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
-- Verifica: la vista conta come la lettura fissa e come le tabelle; i dati finti non lasciano tracce
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_tit  uuid;
  v_nc   uuid;
  v_r    jsonb;
  v_cat  jsonb;
  v_n    integer;
  v_fisso integer;
begin
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then
    raise notice 'Verifica: nessun titolare in questo database, le prove sono state saltate.';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  v_cat := public.memo_catalogo();
  if (v_cat -> 'viste' -> 'haccp' ->> 'colonna_data') is distinct from 'quando' then
    raise exception 'VERIFICA (1): la colonna di data dell''HACCP non e'' quando.'; end if;
  if (v_cat -> 'viste' -> 'haccp' -> 'colonne') ?| array['eseguita_da', 'supplier_id', 'equipment_id', 'performed_by'] then
    raise exception 'VERIFICA (1): la vista mostra una colonna riservata.'; end if;
  if (v_cat -> 'viste' -> 'conteggi_cassa' ->> 'colonna_data') is distinct from 'contato_il'
     or (v_cat -> 'viste' -> 'preventivi' ->> 'colonna_data') is distinct from 'data_evento'
     or (v_cat -> 'viste' -> 'conti_sala' ->> 'colonna_data') is distinct from 'serata' then
    raise exception 'VERIFICA (1): il catalogo delle viste di prima e'' cambiato.'; end if;

  -- (2) la vista conta come la lettura fissa (che segue le pagine): tutti i registri, tutti i tempi
  select coalesce(max(l.conteggio), 0) into v_fisso from memo_leggi_haccp(null) l;
  select count(*)::integer into v_n from memo_lettura.memo_v_haccp;
  if v_n is distinct from v_fisso then
    raise exception 'VERIFICA (2): la vista HACCP ha % righe e la lettura fissa % (devono essere uguali).', v_n, v_fisso; end if;
  select count(*) filter (where conforme is false)::integer into v_n from memo_lettura.memo_v_haccp where registro = 'temperature';
  if v_n is distinct from (select count(*)::integer from public.v_haccp_temperature_logs where is_compliant is false) then
    raise exception 'VERIFICA (3): le temperature fuori soglia non sono quelle della pagina.'; end if;

  -- (3) una non conformita' finta, trovata dalla porta con il suo periodo
  insert into haccp_non_conformities (category, description, detected_at, resolved)
  values ('altro', 'ZZ non conformita'' di prova', timestamptz '1995-12-05 10:00+00', false) returning id into v_nc;
  v_r := public.memo_interroga(jsonb_build_object('vista', 'haccp', 'dal', '1995-12-01', 'al', '1995-12-31',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'risolta', 'op', '=', 'valore', false)),
           'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'conta')::integer is distinct from 1 then
    raise exception 'VERIFICA (4): la porta non trova la non conformita'' aperta di prova: %', v_r; end if;
  begin
    perform public.memo_interroga(jsonb_build_object('vista', 'haccp'));
    reset role;
    raise exception 'VERIFICA (5): senza intervallo di date la porta doveva rifiutare.';
  exception when others then
    reset role;
    if sqlerrm like 'VERIFICA%' then raise; end if;
  end;
  set local role memo_lettore;
  begin
    perform 1 from public.haccp_non_conformities limit 1;
    reset role;
    raise exception 'VERIFICA (6): memo_lettore ha letto la tabella delle non conformita''.';
  exception when insufficient_privilege then
    reset role;
  end;

  perform set_config('request.jwt.claims', null, true);
  delete from haccp_non_conformities where id = v_nc;
  delete from deleted_records where record_id = v_nc::text;
  perform pretendi_nessun_residuo(v_foto, 'la verifica della vista HACCP di MEMO');
  raise notice 'verifica: la vista HACCP conta come la lettura fissa, la porta la interroga e non lascia tracce';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000012', 'memo_l5_vista_haccp') on conflict (version) do nothing;
