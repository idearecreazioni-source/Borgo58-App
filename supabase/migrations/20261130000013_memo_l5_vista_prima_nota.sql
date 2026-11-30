-- =====================================================================
-- MEMO LIBERO, PASSO L5 (4ª vista): LA PRIMA NOTA (30/11/2026)
-- =====================================================================
-- Quarta vista. `memo_v_prima_nota`: i movimenti di cassa e di banca della prima nota, uno per riga, con la STESSA regola della
-- lettura fissa `memo_leggi_cassa` (che segue la pagina): tutti i movimenti, per soggetto (la societa' o la tasca), titolo =
-- causale; l'importo con segno = entrata meno uscita (la regola con cui la lettura fissa calcola il totale).
-- Per domande come «quanto ho speso in ottobre per causale», «le entrate per mezzo», «quanti movimenti in banca a novembre».
--
-- ⚠️ IL SALDO NON E' QUI. Il saldo vero lo da' `saldo_tesoreria` (la lettura fissa lo porta in ogni riga): sommare i movimenti
--    di un periodo NON da' il saldo (mancano i movimenti prima e i conteggi di cassa). La descrizione della vista lo dice.
-- 🔴 Cosa NON c'e': il codice fiscale del raccoglitore e la regione di raccolta (dati di persone), le note, il riferimento del
--    pagamento e del documento, i legami con fatture, prestiti, prenotazioni e conti (id), l'id vero.
-- La colonna di data (`data`) si dichiara sulla colonna (commento «memo:data»): nessuna funzione riscritta.
-- =====================================================================

create or replace view memo_lettura.memo_v_prima_nota with (security_invoker = false) as
select m.id                                                          as riga_id,
       e.name                                                        as soggetto,
       m.movement_date                                               as data,
       m.direction::text                                             as verso,
       m.amount                                                      as importo,
       (case when m.direction::text = 'entrata' then m.amount else -m.amount end) as importo_con_segno,
       c.label::text                                                 as causale,
       m.business_purpose                                            as descrizione,
       m.mezzo                                                       as mezzo,
       m.e_investimento                                              as e_investimento,
       m.is_owner_injection                                          as versamento_del_socio,
       m.created_at                                                  as registrato_il
  from public.cash_movements m
  left join public.entities e on e.id = m.entity_id
  left join public.cash_causali c on c.id = m.causale_id;
comment on view memo_lettura.memo_v_prima_nota is
  'La prima nota (cassa e banca), un movimento per riga, per soggetto (societa'' o tasca). importo_con_segno = entrata meno uscita. La somma di un periodo NON e'' il saldo: il saldo vero e'' nella lettura fissa della cassa. Senza note, codici fiscali, riferimenti e collegamenti.';
comment on column memo_lettura.memo_v_prima_nota.data is 'memo:data';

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
-- Verifica: la vista conta e somma come la tabella e come la lettura fissa; i dati riservati non escono; zero residui
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_tit  uuid;
  v_ent  uuid;
  v_m1   uuid;
  v_m2   uuid;
  v_r    jsonb;
  v_cat  jsonb;
  v_n    integer;
begin
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  if v_tit is null or v_ent is null then
    raise notice 'Verifica: manca un titolare o una societa'' in questo database, le prove sono state saltate.';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  v_cat := public.memo_catalogo();
  if (v_cat -> 'viste' -> 'prima_nota' ->> 'colonna_data') is distinct from 'data' then
    raise exception 'VERIFICA (1): la colonna di data della prima nota non e'' data.'; end if;
  if (v_cat -> 'viste' -> 'prima_nota' -> 'colonne') ?| array['forager_tax_code', 'harvest_region', 'note', 'document_reference', 'riferimento_pagamento', 'entity_id'] then
    raise exception 'VERIFICA (1): la vista mostra una colonna riservata.'; end if;
  if (v_cat -> 'viste' -> 'haccp' ->> 'colonna_data') is distinct from 'quando'
     or (v_cat -> 'viste' -> 'conteggi_cassa' ->> 'colonna_data') is distinct from 'contato_il'
     or (v_cat -> 'viste' -> 'conti_sala' ->> 'colonna_data') is distinct from 'serata' then
    raise exception 'VERIFICA (1): il catalogo delle viste di prima e'' cambiato.'; end if;

  -- (2) la vista come la tabella, soggetto per soggetto, e come la regola della lettura fissa (entrata meno uscita)
  if exists (
    select 1
      from (select entity_id, count(*) n, sum(case when direction::text = 'entrata' then amount else -amount end) s
              from cash_movements group by entity_id) t
      full join (select e.id as entity_id, count(*) n, sum(v.importo_con_segno) s
                   from memo_lettura.memo_v_prima_nota v join entities e on e.name = v.soggetto group by e.id) w
        on w.entity_id = t.entity_id
     where t.n is distinct from w.n or t.s is distinct from w.s) then
    raise exception 'VERIFICA (2): la vista della prima nota non conta o non somma come la tabella.'; end if;
  select count(*)::integer into v_n from memo_lettura.memo_v_prima_nota;
  if v_n is distinct from (select count(*)::integer from cash_movements) then
    raise exception 'VERIFICA (2): la vista ha % righe, la tabella %.', v_n, (select count(*) from cash_movements); end if;

  -- (3) due movimenti finti nel 1995, con dati riservati dentro, e la porta
  insert into cash_movements (entity_id, direction, amount, movement_date, business_purpose, note, forager_tax_code, document_reference)
  values (v_ent, 'entrata', 100.00, date '1995-12-05', 'ZZ entrata di prova', 'NOTA SEGRETA', 'ZZCODICEFISCALE', 'DOC-SEGRETO')
  returning id into v_m1;
  insert into cash_movements (entity_id, direction, amount, movement_date, business_purpose)
  values (v_ent, 'uscita', 30.00, date '1995-12-06', 'ZZ uscita di prova') returning id into v_m2;
  v_r := public.memo_interroga(jsonb_build_object('vista', 'prima_nota', 'dal', '1995-12-01', 'al', '1995-12-31',
           'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'), jsonb_build_object('fn', 'somma', 'colonna', 'importo_con_segno'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'conta')::integer is distinct from 2 or (v_r -> 'righe' -> 0 ->> 'somma_importo_con_segno')::numeric is distinct from 70 then
    raise exception 'VERIFICA (3): la porta non conta come la tabella: %', v_r; end if;
  v_r := public.memo_interroga(jsonb_build_object('vista', 'prima_nota', 'dal', '1995-12-01', 'al', '1995-12-31'));
  reset role;
  if v_r::text ilike '%NOTA SEGRETA%' or v_r::text like '%ZZCODICEFISCALE%' or v_r::text like '%DOC-SEGRETO%' then
    raise exception 'VERIFICA (4): un dato riservato del movimento e'' uscito dalla porta.'; end if;
  begin
    perform public.memo_interroga(jsonb_build_object('vista', 'prima_nota'));
    reset role;
    raise exception 'VERIFICA (5): senza intervallo di date la porta doveva rifiutare.';
  exception when others then
    reset role;
    if sqlerrm like 'VERIFICA%' then raise; end if;
  end;
  set local role memo_lettore;
  begin
    perform 1 from public.cash_movements limit 1;
    reset role;
    raise exception 'VERIFICA (6): memo_lettore ha letto la tabella dei movimenti.';
  exception when insufficient_privilege then
    reset role;
  end;

  perform set_config('request.jwt.claims', null, true);
  delete from cash_movements where id in (v_m1, v_m2);
  delete from deleted_records where record_id in (v_m1::text, v_m2::text);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della vista della prima nota di MEMO');
  raise notice 'verifica: la vista della prima nota conta come la tabella, la porta la interroga e i dati riservati non escono';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000013', 'memo_l5_vista_prima_nota') on conflict (version) do nothing;
