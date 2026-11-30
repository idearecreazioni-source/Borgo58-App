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
  importo_incassato numeric(12,2)
);

alter table chiusure_in_seguito drop constraint if exists chiusure_in_seguito_un_conto_una_riga;
alter table chiusure_in_seguito add constraint chiusure_in_seguito_un_conto_una_riga unique (order_id);
comment on constraint chiusure_in_seguito_un_conto_una_riga on chiusure_in_seguito is
  'Ogni conto ha una sola riga nel registro: se torna «da incassare» la riga si riapre, non se ne scrive una seconda.';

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
  if new.status::text = 'da_incassare' and old.status::text is distinct from 'da_incassare' then
    insert into chiusure_in_seguito (order_id, tavolo, nome, importo, chiuso_da, chiuso_il)
    values (new.id, new.table_label, new.nome_da_incassare, incasso_conto(new.id),
            coalesce(new.da_incassare_da, auth.uid()), coalesce(new.closed_at, now()))
    on conflict (order_id) do update
       set tavolo = excluded.tavolo, nome = excluded.nome, importo = excluded.importo,
           chiuso_da = excluded.chiuso_da, chiuso_il = excluded.chiuso_il,
           incassato_da = null, incassato_il = null, importo_incassato = null;
  elsif old.status::text = 'da_incassare' and new.status::text is distinct from 'da_incassare' then
    update chiusure_in_seguito
       set incassato_il      = coalesce(new.incassato_il, now()),
           incassato_da      = auth.uid(),
           importo_incassato = incasso_conto(new.id),
           nome              = coalesce(new.nome_da_incassare, nome)
     where order_id = new.id;
  end if;
  return new;
end;
$fn$;

comment on function orders_registro_in_seguito() is
  'Scrive e completa da solo il registro dei conti chiusi «in seguito» quando un conto entra o esce dallo stato «da incassare» (30/11/2026).';
revoke all on function orders_registro_in_seguito() from public, anon, authenticated;

drop trigger if exists orders_registro_in_seguito on orders;
create trigger orders_registro_in_seguito
  after update of status on orders
  for each row execute function orders_registro_in_seguito();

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
         (count(*) filter (where r.incassato_il is not null))::integer,
         (count(*) filter (where r.incassato_il is null))::integer,
         coalesce(sum(r.importo), 0),
         coalesce(sum(r.importo) filter (where r.incassato_il is null), 0),
         coalesce(max(serata_di_servizio() - serata_di_servizio(r.chiuso_il)) filter (where r.incassato_il is null), 0)::integer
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

  -- Pulizia: per identificativo, dentro l'ordine giusto.
  v_ids := v_ids || v_c::text || v_c3::text
        || coalesce((select array_agg(id::text) from order_items where order_id = v_c), '{}')
        || coalesce((select array_agg(id::text) from order_payments where order_id = v_c), '{}');
  alter table order_items disable trigger trg_riga_servita;
  delete from chiusure_in_seguito where order_id in (v_c, v_c3);
  delete from anomalie_scarico where order_id in (v_c, v_c3);
  delete from stock_consumptions where order_id in (v_c, v_c3);
  delete from order_items where order_id in (v_c, v_c3);
  delete from order_payments where order_id in (v_c, v_c3);
  delete from orders where id in (v_c, v_c3);
  alter table order_items enable trigger trg_riga_servita;
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del registro dei conti in seguito');
  raise notice 'verifica: il registro si scrive da solo alla chiusura e si completa all''incasso, lo staff non lo vede ne'' lo scrive, il riepilogo conta';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000003', 'il_registro_dei_conti_in_seguito')
on conflict (version) do nothing;
