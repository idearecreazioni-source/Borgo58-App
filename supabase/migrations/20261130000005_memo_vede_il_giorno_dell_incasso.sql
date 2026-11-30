-- ============================================================================
-- MEMO VEDE IL GIORNO DELL'INCASSO (30/11/2026)
-- ============================================================================
-- Un conto chiuso «in seguito» e' consumato un giorno e incassato giorni dopo. Le pagine di cassa (migrazione
-- 20261130000004) attribuiscono i soldi al giorno dell'INCASSO. La vista di MEMO `memo_v_conti_sala` deve fare lo stesso,
-- altrimenti MEMO e la pagina Cassa darebbero due «incassato» diversi per la stessa serata.
--
--   serata        = la serata di servizio di coalesce(incassato_il, closed_at)   (prima: solo closed_at)
--   chiuso_il     = resta il momento del consumo (closed_at)
--   incassato_il  = NUOVO, in fondo: quando sono entrati i soldi (vuoto per i conti normali)
--   serata_consumo = NUOVO, in fondo: la serata del consumo
--
-- Per i conti normali `incassato_il` e' vuoto e non cambia NIENTE. Le colonne nuove vanno in fondo (regola delle viste:
-- `create or replace view` accetta solo colonne aggiunte alla fine). `memo_v_incassi_giornalieri` legge `serata` e quindi
-- segue da sola; i conti ancora «da incassare» non hanno incasso (stato fuori da chiuso/omaggiato) e non compaiono.
-- ============================================================================

create or replace view memo_lettura.memo_v_conti_sala with (security_invoker = false) as
select o.id                                   as riga_id,
       en.name                                as societa,
       memo_lettura.f_serata(coalesce(o.incassato_il, o.closed_at)) as serata,
       o.opened_at                            as aperto_il,
       o.closed_at                            as chiuso_il,
       o.status::text                         as stato,
       o.table_label                          as tavolo,
       o.coperti                              as coperti,
       o.linea                                as linea,
       tc.righe                               as totale_righe,
       tc.totale                              as totale_conto,
       case when o.status in ('chiuso', 'omaggiato')
            then coalesce(d.collected_amount, tc.totale) end as incasso,
       d.type::text                           as tipo_sconto_omaggio,
       d.full_amount                          as importo_pieno,
       d.causale_note                         as motivo_sconto_omaggio,
       o.payment_method::text                 as metodo_pagamento,
       pg.mezzi                               as mezzi_pagamento,
       pg.pagato                              as pagato,
       o.documento_fiscale                    as documento_fiscale,
       o.documento_numero                     as documento_numero,
       o.documento_emesso_il                  as documento_emesso_il,
       cu.name                                as cliente,
       (o.reservation_id is not null)         as da_prenotazione,
       o.cancel_reason                        as motivo_annullo,
       o.note                                 as note,
       o.incassato_il                         as incassato_il,
       memo_lettura.f_serata(o.closed_at)     as serata_consumo
  from public.orders o
  join public.entities en on en.id = o.entity_id
  left join public.discounts_gifts d on d.id = o.discount_gift_id
  left join public.customers cu on cu.id = o.customer_id
 cross join lateral memo_lettura.f_totale_conto(o.id) tc
  left join lateral (
    select string_agg(p.mezzo || ' ' || p.importo::text, ' + ' order by p.created_at) as mezzi,
           sum(p.importo) as pagato
      from public.order_payments p
     where p.order_id = o.id
  ) pg on true;
comment on view memo_lettura.memo_v_conti_sala is
  'Conti di sala, uno per conto. incasso = quanto è entrato davvero (sconto/omaggio compreso), solo per i conti chiusi o omaggiati. serata = la serata di servizio in cui sono ENTRATI i soldi (il giorno dell''incasso per un conto chiuso «in seguito», altrimenti quello della chiusura; dopo mezzanotte conta ancora la sera prima). serata_consumo = la serata del consumo; incassato_il = quando sono entrati i soldi (vuoto se il conto è stato pagato subito).';

-- ============================================================================
-- VERIFICA — si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto  jsonb;
  v_ent   uuid;
  v_nome  text;
  v_tit   uuid;
  v_c     uuid;
  v_ids   text[] := '{}';
  v_r     record;
  v_n     integer;
begin
  v_foto := foto_righe();
  select id, name into v_ent, v_nome from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then
    raise notice 'Verifica: nessun titolare in questo database, la prova del conto in seguito e'' stata saltata.';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ memo', 2, 0) returning id into v_c;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  values (v_c, 'VERIFICA piatto', 'cucina', 2, 10, now());
  perform close_order_deferred(v_c);

  -- (1) ancora da incassare: non ha incasso e non entra nelle serate
  select * into v_r from memo_lettura.memo_v_conti_sala where riga_id = v_c;
  if v_r.incasso is not null then raise exception 'VERIFICA (1): un conto da incassare ha gia'' un incasso: %', v_r.incasso; end if;

  perform incassa_conto_differito(v_c, 'contante');
  -- consumato a fine novembre 1995, incassato a inizio dicembre 1995
  update orders set closed_at = timestamptz '1995-11-28 12:00+00', incassato_il = timestamptz '1995-12-03 12:00+00' where id = v_c;

  -- (2) la serata e' quella dell'incasso, il consumo resta leggibile
  select * into v_r from memo_lettura.memo_v_conti_sala where riga_id = v_c;
  if v_r.serata is distinct from date '1995-12-03' then raise exception 'VERIFICA (2): la serata non e'' quella dell''incasso: %', v_r.serata; end if;
  if v_r.serata_consumo is distinct from date '1995-11-28' then raise exception 'VERIFICA (2): la serata del consumo e'' sbagliata: %', v_r.serata_consumo; end if;
  if v_r.incassato_il is null or v_r.incasso < 20 then raise exception 'VERIFICA (2): incasso o data incasso mancanti: %', v_r; end if;

  -- (3) la vista degli incassi del giorno e la quadratura della pagina dicono la stessa cosa, giorno per giorno
  select count(*) into v_n from (
    select q.serata, q.quanti, q.incassato from quadratura_fiscale_per_giorno(v_ent, date '1995-11-20', date '1995-12-10') q
    except
    select v.serata, v.conti, v.incassato from memo_lettura.memo_v_incassi_giornalieri v
     where v.societa = v_nome and v.serata between date '1995-11-20' and date '1995-12-10'
  ) x;
  if v_n <> 0 then raise exception 'VERIFICA (3): MEMO e la quadratura della pagina non coincidono sul giorno dell''incasso.'; end if;
  if exists (select 1 from memo_lettura.memo_v_incassi_giornalieri where societa = v_nome and serata = date '1995-11-28') then
    raise exception 'VERIFICA (3): c''e'' ancora un incasso nel giorno del consumo.';
  end if;

  -- (4) un conto normale non cambia: serata = serata della chiusura, nessuna data di incasso
  select count(*) into v_n from memo_lettura.memo_v_conti_sala
   where incassato_il is null and serata is distinct from serata_consumo;
  if v_n <> 0 then raise exception 'VERIFICA (4): % conti normali con serata diversa da quella del consumo.', v_n; end if;

  -- Pulizia: per identificativo, dentro l'ordine giusto.
  v_ids := array[v_c::text]
        || coalesce((select array_agg(id::text) from order_items where order_id = v_c), '{}')
        || coalesce((select array_agg(id::text) from order_payments where order_id = v_c), '{}')
        || coalesce((select array_agg(id::text) from chiusure_in_seguito where order_id = v_c), '{}');
  alter table order_items disable trigger trg_riga_servita;
  perform set_config('borgo58.pulizia_registro', '1', true);
  delete from chiusure_in_seguito where order_id = v_c;
  perform set_config('borgo58.pulizia_registro', '', true);
  delete from anomalie_scarico where order_id = v_c;
  delete from stock_consumptions where order_id = v_c;
  delete from order_items where order_id = v_c;
  delete from order_payments where order_id = v_c;
  delete from orders where id = v_c;
  alter table order_items enable trigger trg_riga_servita;
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica di MEMO sul giorno dell''incasso');
  raise notice 'verifica: la vista di MEMO attribuisce i soldi al giorno dell''incasso e coincide con la quadratura della pagina';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000005', 'memo_vede_il_giorno_dell_incasso')
on conflict (version) do nothing;
