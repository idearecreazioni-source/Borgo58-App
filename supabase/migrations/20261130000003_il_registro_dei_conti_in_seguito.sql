-- ============================================================================
-- IL REGISTRO DEI CONTI CHIUSI «IN SEGUITO» (30/11/2026)
-- ============================================================================
-- Perche': un conto chiuso «in seguito» e' soldi che non sono ancora entrati. Il titolare vuole una traccia che NON si
-- cancella e non si riscrive: chi l'ha chiuso, quando, quanto valeva, quando e da chi e' stato incassato. Nessuna
-- notifica: e' un registro da guardare, non un campanello.
--
-- Come funziona: un guardiano sull'ordine (`orders`) scrive da solo la riga quando il conto passa a «da incassare» e la
-- completa quando ne esce (incassato). Non cambia le funzioni della migrazione 20261130000002: le due strade, la chiusura
-- e l'incasso, restano quelle. Lo staff non puo' ne' leggere ne' scrivere il registro; lo legge solo il titolare, e il
-- riepilogo per persona (`riepilogo_chiusure_in_seguito`) dice quanti conti ha chiuso ciascuno, quanti sono ancora da
-- incassare e da quanti giorni aspettano.
-- ============================================================================

create table if not exists chiusure_in_seguito (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null,
  tavolo          text,
  nome            text,
  importo         numeric(12,2),
  chiuso_da       uuid,
  chiuso_il       timestamptz not null default now(),
  incassato_da    uuid,
  incassato_il    timestamptz,
  importo_incassato numeric(12,2),
  esito           text
);

alter table chiusure_in_seguito drop constraint if exists chiusure_in_seguito_esito_noto;
alter table chiusure_in_seguito add constraint chiusure_in_seguito_esito_noto
  check (esito is null or esito in ('incassato', 'annullato', 'omaggiato', 'riaperto'));
comment on constraint chiusure_in_seguito_esito_noto on chiusure_in_seguito is
  'Come e'' finito il conto: incassato, annullato, omaggiato, riaperto. Vuoto finche'' il conto aspetta ancora.';

-- ⚠️ UNA SOLA RIGA APERTA PER CONTO, non una sola riga: se un conto gia' finito torna «da incassare», nasce una riga NUOVA
--    e la vecchia resta com'e' (la storia non si riscrive).
create unique index if not exists chiusure_in_seguito_una_aperta_per_conto
  on chiusure_in_seguito (order_id) where esito is null;

comment on table chiusure_in_seguito is
  'Registro permanente dei conti chiusi «in seguito»: chi, quando, quanto, e quando e da chi sono stati incassati. Non si cancella e non si riscrive da nessuna schermata; lo legge solo il titolare (30/11/2026).';

alter table chiusure_in_seguito enable row level security;
drop policy if exists chiusure_in_seguito_solo_titolare on chiusure_in_seguito;
create policy chiusure_in_seguito_solo_titolare on chiusure_in_seguito
  for select to authenticated using ((select is_titolare()));

-- Nessuno scrive a mano: scrive solo il guardiano qui sotto (gira come proprietario).
revoke all on chiusure_in_seguito from public, anon, authenticated;
grant select on chiusure_in_seguito to authenticated;

-- ----------------------------------------------------------------------------
-- Il guardiano sull'ordine
-- ----------------------------------------------------------------------------
create or replace function orders_registro_in_seguito()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.status::text = 'da_incassare' and (tg_op = 'INSERT' or old.status::text is distinct from 'da_incassare') then
    insert into chiusure_in_seguito (order_id, tavolo, nome, importo, chiuso_da, chiuso_il)
    values (new.id, new.table_label, new.nome_da_incassare, incasso_conto(new.id),
            coalesce(new.da_incassare_da, auth.uid()), coalesce(new.closed_at, now()))
    on conflict (order_id) where esito is null do nothing;
  elsif tg_op = 'UPDATE' and old.status::text = 'da_incassare' and new.status::text is distinct from 'da_incassare' then
    -- ⚠️ Solo 'chiuso' e' un INCASSO. Annullato, omaggiato o riaperto chiudono la riga con il loro esito e NON scrivono
    --    nessun incasso: un incasso mai avvenuto nel registro sarebbe un dato falso.
    update chiusure_in_seguito
       set esito             = case new.status::text when 'chiuso' then 'incassato'
                                                     when 'annullato' then 'annullato'
                                                     when 'omaggiato' then 'omaggiato'
                                                     else 'riaperto' end,
           incassato_il      = case when new.status::text = 'chiuso' then coalesce(new.incassato_il, now()) end,
           incassato_da      = case when new.status::text = 'chiuso' then auth.uid() end,
           importo_incassato = case when new.status::text = 'chiuso' then incasso_conto(new.id) end,
           nome              = coalesce(new.nome_da_incassare, nome)
     where order_id = new.id and esito is null;
  end if;
  return new;
end;
$fn$;

comment on function orders_registro_in_seguito() is
  'Scrive e completa da solo il registro dei conti chiusi «in seguito» quando un conto entra o esce dallo stato «da incassare» (30/11/2026).';
revoke all on function orders_registro_in_seguito() from public, anon, authenticated;

drop trigger if exists orders_registro_in_seguito on orders;
create trigger orders_registro_in_seguito
  after insert or update of status on orders
  for each row execute function orders_registro_in_seguito();

-- ----------------------------------------------------------------------------
-- Il registro non si riscrive: nemmeno dal proprietario o da service_role
-- ----------------------------------------------------------------------------
-- Si puo' SOLO completare una riga aperta (esito, incassato_*, nome). Chi ha chiuso, quando e quanto valeva non cambiano mai;
-- cancellare e svuotare sono vietati. Solo la pulizia delle verifiche, che annunciano da sole il loro scopo, passa.
create or replace function chiusure_in_seguito_non_si_riscrive()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  if coalesce(current_setting('borgo58.pulizia_registro', true), '') = '1' then
    return coalesce(old, new);
  end if;
  if tg_op = 'UPDATE' then
    if old.esito is null
       and new.order_id = old.order_id and new.chiuso_da is not distinct from old.chiuso_da
       and new.chiuso_il = old.chiuso_il and new.importo is not distinct from old.importo
       and new.tavolo is not distinct from old.tavolo and new.id = old.id then
      return new;
    end if;
  end if;
  raise exception 'Il registro dei conti chiusi in seguito non si riscrive e non si cancella: si completa soltanto una riga ancora aperta.'
    using errcode = '42501';
end;
$fn$;

comment on function chiusure_in_seguito_non_si_riscrive() is
  'Il registro dei conti chiusi «in seguito» si completa e basta: nessuna modifica a chi/quando/quanto, nessuna cancellazione, nemmeno dal proprietario (30/11/2026).';
revoke all on function chiusure_in_seguito_non_si_riscrive() from public, anon, authenticated;

drop trigger if exists chiusure_in_seguito_non_si_riscrive on chiusure_in_seguito;
create trigger chiusure_in_seguito_non_si_riscrive
  before update or delete on chiusure_in_seguito
  for each row execute function chiusure_in_seguito_non_si_riscrive();
drop trigger if exists chiusure_in_seguito_non_si_svuota on chiusure_in_seguito;
create trigger chiusure_in_seguito_non_si_svuota
  before truncate on chiusure_in_seguito
  for each statement execute function chiusure_in_seguito_non_si_riscrive();

-- ----------------------------------------------------------------------------
-- Il riepilogo per persona — solo il titolare
-- ----------------------------------------------------------------------------
create or replace function riepilogo_chiusure_in_seguito(p_dal date default null, p_al date default null)
returns table (
  chi                    uuid,
  email                  text,
  chiusi                 integer,
  incassati              integer,
  ancora_da_incassare    integer,
  importo_chiuso         numeric,
  importo_ancora_da_incassare numeric,
  attesa_massima_giorni  integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (select is_titolare()) then
    raise exception 'Il riepilogo dei conti chiusi in seguito e'' del titolare.';
  end if;

  return query
  select r.chiuso_da,
         (select u.email::text from auth.users u where u.id = r.chiuso_da),
         count(*)::integer,
         (count(*) filter (where r.esito = 'incassato'))::integer,
         (count(*) filter (where r.esito is null))::integer,
         coalesce(sum(r.importo), 0),
         coalesce(sum(r.importo) filter (where r.esito is null), 0),
         coalesce(max(serata_di_servizio() - serata_di_servizio(r.chiuso_il)) filter (where r.esito is null), 0)::integer
    from chiusure_in_seguito r
   where (p_dal is null or serata_di_servizio(r.chiuso_il) >= p_dal)
     and (p_al  is null or serata_di_servizio(r.chiuso_il) <= p_al)
   group by r.chiuso_da
   order by 7 desc nulls last, 3 desc;
end;
$$;

comment on function riepilogo_chiusure_in_seguito(date, date) is
  'Per ogni persona: quanti conti ha chiuso «in seguito», quanti sono stati incassati, quanti e quanto restano da incassare e da quanti giorni aspetta il piu'' vecchio. Si puo'' restringere a un periodo (serata di servizio). Solo il titolare (30/11/2026).';
revoke all on function riepilogo_chiusure_in_seguito(date, date) from public, anon, authenticated;
grant execute on function riepilogo_chiusure_in_seguito(date, date) to authenticated;

-- ============================================================================
-- VERIFICA — si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto   jsonb;
  v_ent    uuid;
  v_tit    uuid;
  v_staff  uuid;
  v_chi    uuid;
  v_c      uuid;
  v_c3     uuid;
  v_c4     uuid;
  v_ids    text[] := '{}';
  v_n      integer;
  v_r      record;
begin
  v_foto := foto_righe();
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role <> 'titolare' limit 1;
  if v_tit is null then
    raise exception 'VERIFICA: nessun titolare, impossibile provare.';
  end if;
  v_chi := coalesce(v_staff, v_tit);
  if v_staff is null then
    raise notice 'verifica: nessuno staff in questo database: i permessi dello staff NON sono provati qui';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ registro', 2, 0) returning id into v_c;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  values (v_c, 'VERIFICA piatto', 'cucina', 2, 10, now());

  -- (1) la chiusura «in seguito» scrive la riga da sola: chi, quanto, non ancora incassato
  perform set_config('request.jwt.claims', json_build_object('sub', v_chi, 'role', 'authenticated')::text, true);
  perform close_order_deferred(v_c, 'VERIFICA nome');
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
  select * into v_r from chiusure_in_seguito where order_id = v_c;
  if v_r.id is null or v_r.importo <> 20 or v_r.chiuso_da is distinct from v_chi
     or v_r.incassato_il is not null or v_r.nome <> 'VERIFICA nome' then
    raise exception 'VERIFICA (1): il registro non ha la riga giusta dopo la chiusura: %', v_r;
  end if;

  -- (2) il riepilogo del titolare conta quel conto fra gli ancora da incassare di chi l'ha chiuso
  select * into v_r from riepilogo_chiusure_in_seguito() where chi = v_chi;
  if v_r.chi is null or v_r.ancora_da_incassare < 1 or v_r.importo_ancora_da_incassare < 20 then
    raise exception 'VERIFICA (2): il riepilogo non conta il conto appena chiuso: %', v_r;
  end if;

  if v_staff is not null then
    -- (3) LO STAFF non legge il registro, non lo scrive, non vede il riepilogo
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into v_n from chiusure_in_seguito;
    if v_n <> 0 then
      reset role;
      raise exception 'VERIFICA (3): lo staff legge il registro.';
    end if;
    begin
      update chiusure_in_seguito set chiuso_da = null where order_id = v_c;
      reset role;
      raise exception 'VERIFICA (3): lo staff ha potuto scrivere nel registro.';
    exception when others then
      reset role;
      if sqlerrm like 'VERIFICA (3)%' then raise; end if;
      if sqlstate <> '42501' then
        raise exception 'VERIFICA (3): errore diverso (%) da quello atteso: %', sqlstate, sqlerrm;
      end if;
    end;
    begin
      perform riepilogo_chiusure_in_seguito();
      raise exception 'VERIFICA (3): lo staff vede il riepilogo.';
    exception when others then
      if sqlerrm like 'VERIFICA (3)%' then raise; end if;
      if sqlerrm not like '%del titolare%' then
        raise exception 'VERIFICA (3): errore diverso da quello atteso: %', sqlerrm;
      end if;
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
  end if;

  -- (4) l'incasso completa la riga: chi, quando, quanto
  perform incassa_conto_differito(v_c, 'contante');
  select * into v_r from chiusure_in_seguito where order_id = v_c;
  if v_r.incassato_il is null or v_r.incassato_da is distinct from v_tit or v_r.importo_incassato <> 20
     or v_r.chiuso_da is distinct from v_chi then
    raise exception 'VERIFICA (4): l''incasso non ha completato la riga giusta: %', v_r;
  end if;
  select * into v_r from riepilogo_chiusure_in_seguito() where chi = v_chi;
  if v_r.incassati < 1 then
    raise exception 'VERIFICA (4): il riepilogo non conta il conto incassato.';
  end if;

  -- (5) un conto normale, chiuso senza passare da «da incassare», NON entra nel registro
  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ registro normale', 1, 0) returning id into v_c3;
  update orders set status = 'annullato' where id = v_c3;
  if exists (select 1 from chiusure_in_seguito where order_id = v_c3) then
    raise exception 'VERIFICA (5): un conto normale e'' finito nel registro.';
  end if;

  -- (6) UN CONTO «IN SEGUITO» ANNULLATO NON RISULTA INCASSATO: esito annullato, nessun incasso scritto
  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ registro annullato', 1, 0) returning id into v_c4;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  values (v_c4, 'VERIFICA piatto', 'cucina', 1, 10, now());
  perform close_order_deferred(v_c4);
  update orders set status = 'annullato' where id = v_c4;
  select * into v_r from chiusure_in_seguito where order_id = v_c4;
  if v_r.esito is distinct from 'annullato' or v_r.incassato_il is not null or v_r.incassato_da is not null
     or v_r.importo_incassato is not null then
    raise exception 'VERIFICA (6): un conto annullato risulta incassato o senza esito: %', v_r;
  end if;

  -- (7) LA STORIA NON SI RISCRIVE: nemmeno da proprietario si cambia il chi/quanto o si cancella
  begin
    update chiusure_in_seguito set importo = 1 where order_id = v_c;
    raise exception 'VERIFICA (7): il registro si e'' lasciato riscrivere.';
  exception when others then
    if sqlerrm like 'VERIFICA (7)%' then raise; end if;
    if sqlstate <> '42501' then raise exception 'VERIFICA (7): errore diverso (%): %', sqlstate, sqlerrm; end if;
  end;
  begin
    delete from chiusure_in_seguito where order_id = v_c;
    raise exception 'VERIFICA (7): il registro si e'' lasciato cancellare.';
  exception when others then
    if sqlerrm like 'VERIFICA (7)%' then raise; end if;
    if sqlstate <> '42501' then raise exception 'VERIFICA (7): errore diverso (%): %', sqlstate, sqlerrm; end if;
  end;

  -- (8) UN CONTO INCASSATO CHE TORNA «DA INCASSARE» NON CANCELLA LA STORIA: due righe, la vecchia intatta
  update orders set status = 'da_incassare' where id = v_c;
  select count(*) into v_n from chiusure_in_seguito where order_id = v_c;
  if v_n <> 2 or not exists (select 1 from chiusure_in_seguito where order_id = v_c and esito = 'incassato' and incassato_il is not null) then
    raise exception 'VERIFICA (8): tornando «da incassare» la storia dell''incasso e'' stata persa (righe: %).', v_n;
  end if;

  -- Pulizia: per identificativo, dentro l'ordine giusto.
  v_ids := v_ids || v_c::text || v_c3::text || v_c4::text
        || coalesce((select array_agg(id::text) from order_items where order_id in (v_c, v_c3, v_c4)), '{}')
        || coalesce((select array_agg(id::text) from order_payments where order_id in (v_c, v_c3, v_c4)), '{}');
  alter table order_items disable trigger trg_riga_servita;
  v_ids := v_ids || coalesce((select array_agg(id::text) from chiusure_in_seguito where order_id in (v_c, v_c3, v_c4)), '{}');
  perform set_config('borgo58.pulizia_registro', '1', true);
  delete from chiusure_in_seguito where order_id in (v_c, v_c3, v_c4);
  perform set_config('borgo58.pulizia_registro', '', true);
  delete from anomalie_scarico where order_id in (v_c, v_c3, v_c4);
  delete from stock_consumptions where order_id in (v_c, v_c3, v_c4);
  delete from order_items where order_id in (v_c, v_c3, v_c4);
  delete from order_payments where order_id in (v_c, v_c3, v_c4);
  delete from orders where id in (v_c, v_c3, v_c4);
  alter table order_items enable trigger trg_riga_servita;
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del registro dei conti in seguito');
  raise notice 'verifica: il registro si scrive da solo alla chiusura e si completa all''incasso, lo staff non lo vede ne'' lo scrive, il riepilogo conta';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000003', 'il_registro_dei_conti_in_seguito')
on conflict (version) do nothing;
