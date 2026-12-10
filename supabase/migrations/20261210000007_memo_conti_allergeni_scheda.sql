-- Revisione del 9/12, punti 13 e 12 e basso 30.
--  13) MEMO contava coperti e conti anche di conti annullati, aperti o da incassare:
--      per quelli serata e coperti restano vuoti.
--  12) L'AI delle schede puo' aggiungere allergeni, mai togliere quelli gia' segnati.
--  30) La versione della Scheda per MEMO cambia anche quando cambia solo il testo.

create or replace view memo_lettura.memo_v_conti_sala with (security_invoker = false) as
select o.id                                   as riga_id,
       en.name                                as societa,
       case when o.status in ('chiuso', 'omaggiato')
            then memo_lettura.f_serata(coalesce(o.incassato_il, o.closed_at)) end as serata,
       o.opened_at                            as aperto_il,
       o.closed_at                            as chiuso_il,
       o.status::text                         as stato,
       o.table_label                          as tavolo,
       case when o.status in ('chiuso', 'omaggiato') then o.coperti end as coperti,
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
  'Conti di sala, uno per conto. incasso = quanto è entrato davvero (sconto/omaggio compreso), solo per i conti chiusi o omaggiati. serata e coperti sono vuoti per i conti non chiusi (aperti, annullati, da incassare): quelli si cercano per stato e serata_consumo. serata = la serata di servizio in cui sono ENTRATI i soldi (il giorno dell''incasso per un conto chiuso «in seguito», altrimenti quello della chiusura; dopo mezzanotte conta ancora la sera prima). serata_consumo = la serata del consumo; incassato_il = quando sono entrati i soldi (vuoto se il conto è stato pagato subito).';

do $modifica$
declare
  v_def text;
  v_passo record;
begin
  for v_passo in
    select * from (values
      ('public.applica_scheda_prodotto(uuid, jsonb)', 'unnest(coalesce(allergens',
        'set allergens = v_allergeni,',
        'set allergens = (select coalesce(array_agg(distinct a), ''{}'') from unnest(coalesce(allergens, ''{}'') || v_allergeni) a),'),
      ('public.scheda_per_memo()', 'md5(v_testo)',
        '|| '':'' || v_voci || '':'' || v_escluse,',
        '|| '':'' || v_voci || '':'' || v_escluse || '':'' || md5(v_testo),')
    ) as p(funzione, segno, ancora, nuovo)
  loop
    v_def := replace(pg_get_functiondef(v_passo.funzione::regprocedure), E'\r', '');
    if position(v_passo.segno in v_def) > 0 then continue; end if;
    if (length(v_def) - length(replace(v_def, v_passo.ancora, ''))) / length(v_passo.ancora) <> 1 then
      raise exception '% non ha l''aggancio atteso, confronta il corpo vivo.', v_passo.funzione;
    end if;
    execute replace(v_def, v_passo.ancora, v_passo.nuovo);
  end loop;
end $modifica$;

do $verifica$
begin
  if exists (select 1 from memo_lettura.memo_v_conti_sala
              where stato not in ('chiuso', 'omaggiato') and (serata is not null or coperti is not null)) then
    raise exception 'VERIFICA: un conto non chiuso ha ancora serata o coperti.';
  end if;
  if (select reloptions from pg_class where oid = 'memo_lettura.memo_v_conti_sala'::regclass)
       is distinct from array['security_invoker=false']
     or not has_table_privilege('memo_lettore', 'memo_lettura.memo_v_conti_sala', 'select')
     or has_table_privilege('authenticated', 'memo_lettura.memo_v_conti_sala', 'select') then
    raise exception 'VERIFICA: i permessi della vista sono cambiati.';
  end if;
  if pg_get_functiondef('public.applica_scheda_prodotto(uuid, jsonb)'::regprocedure) not like '%unnest(coalesce(allergens%' then
    raise exception 'VERIFICA: l''AI puo'' ancora togliere allergeni.';
  end if;
  if pg_get_functiondef('public.scheda_per_memo()'::regprocedure) not like '%md5(v_testo)%' then
    raise exception 'VERIFICA: la versione della Scheda non guarda il testo.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261210000007', 'memo_conti_allergeni_scheda')
on conflict do nothing;
