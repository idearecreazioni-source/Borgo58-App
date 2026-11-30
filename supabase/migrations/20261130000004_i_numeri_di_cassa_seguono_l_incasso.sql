-- ============================================================================
-- «PAGAMENTO IN SEGUITO» — PR3: I NUMERI DI CASSA SEGUONO L'INCASSO (30/11/2026)
-- ============================================================================
-- Un conto chiuso «in seguito» e' consumato un giorno e incassato giorni dopo. I SOLDI e i documenti fiscali appartengono al
-- giorno in cui entrano (`incassato_il`); il consumo, il magazzino e le prenotazioni restano al giorno del consumo
-- (`closed_at`). Per un conto normale `incassato_il` e' vuoto e non cambia NIENTE: l'espressione ovunque e'
--   coalesce(o.incassato_il, o.closed_at)
-- ⚠️ Ogni corpo qui sotto e' preso VIVO dal database (Prova) e cambiato SOLO in quell'espressione: nessuna riscrittura a
--    memoria. Il saldo di cassa (`saldo_tesoreria`) non ha una data e non cambia.
-- ⚠️ DECISIONE PRESA SENZA CHIEDERE (da confermare con Alessio): in `misure_del_mese` il conto segue l'incasso in TUTTI i
--    suoi numeri (conti, coperti, ricavi, food cost), cosi' lo scontrino medio e il margine del mese restano coerenti.
--    Il food cost di un conto incassato in ritardo si sposta quindi di mese con i ricavi (e' raro e di pochi giorni).
-- ============================================================================

-- rete-guardie: quadratura_fiscale — la quadratura attribuisce il conto al giorno dell'INCASSO, non del consumo
create or replace function quadratura_fiscale(p_entity_id uuid, p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date)
 RETURNS TABLE(incassato numeric, fiscalizzato numeric, da_fiscalizzare numeric, quanti_da_fare integer, fatture_da_emettere numeric, quante_fatture integer, dal date, al date, avvertenza text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dal date := coalesce(p_dal, date_trunc('month', oggi_a_roma())::date);
  v_al  date := coalesce(p_al, oggi_a_roma());
begin
  if not is_titolare() then
    raise exception 'La quadratura fiscale è riservata al titolare.';
  end if;

  return query
  with conti as (
    select o.documento_fiscale,
           coalesce(d.collected_amount, t.totale) as incasso
      from orders o
      left join discounts_gifts d on d.id = o.discount_gift_id
      cross join lateral totale_conto(o.id) t
     where o.entity_id = p_entity_id
       and o.status in ('chiuso', 'omaggiato')
       and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) between v_dal and v_al
  ),
  reali as (select * from conti where incasso > 0)
  select
    coalesce((select sum(incasso) from reali), 0),
    coalesce((select sum(incasso) from reali
               where documento_fiscale in ('scontrino', 'fattura')), 0),
    coalesce((select sum(incasso) from reali
               where documento_fiscale is null or documento_fiscale = 'fattura_da_emettere'), 0),
    coalesce((select count(*) from reali
               where documento_fiscale is null or documento_fiscale = 'fattura_da_emettere'), 0)::integer,
    coalesce((select sum(incasso) from reali where documento_fiscale = 'fattura_da_emettere'), 0),
    coalesce((select count(*) from reali where documento_fiscale = 'fattura_da_emettere'), 0)::integer,
    v_dal, v_al,
    -- Il numero e il suo limite viaggiano insieme.
    (case
       when (select count(*) from reali) = 0 then
         'Nessun conto incassato nel periodo.'
       when (select count(*) from reali
              where documento_fiscale is null or documento_fiscale = 'fattura_da_emettere') = 0 then
         'Tutti i conti incassati del periodo hanno il loro documento.'
       -- ⚠️ Il singolare non è una finezza: «1 conti» in una schermata di
       -- soldi fa dubitare del numero accanto.
       when (select count(*) from reali
              where documento_fiscale is null or documento_fiscale = 'fattura_da_emettere') = 1 then
         'Un conto incassato non ha ancora un documento fiscale. Resta in elenco finché non lo emetti: non sparisce da solo.'
       else
         (select count(*) from reali
           where documento_fiscale is null or documento_fiscale = 'fattura_da_emettere')
         || ' conti incassati non hanno ancora un documento fiscale. Restano in elenco finché non li emetti: non spariscono da soli.'
     end)
    || ' Gli omaggi non sono contati: non incassano niente, quindi non c''è corrispettivo da emettere.'
    || (case
          when exists (select 1 from reali where documento_fiscale = 'scontrino') then ''
          else ' Finché non c''è il registratore telematico nessuno scontrino può essere battuto, quindi è normale che qui risulti tutto da fare.'
        end);
end;
$function$;

-- rete-guardie: quadratura_fiscale_per_giorno — i soldi di un conto incassato in ritardo vanno al giorno in cui sono entrati
create or replace function quadratura_fiscale_per_giorno(p_entity_id uuid, p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date)
 RETURNS TABLE(serata date, quanti integer, incassato numeric, scontrinato numeric, da_fiscalizzare numeric, quanti_da_fare integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dal date := coalesce(p_dal, date_trunc('month', oggi_a_roma())::date);
  v_al  date := coalesce(p_al, oggi_a_roma());
begin
  if not is_titolare() then
    raise exception 'La quadratura fiscale e'' riservata al titolare.';
  end if;

  return query
  with conti as (
    select serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) as sera,
           o.documento_fiscale,
           coalesce(d.collected_amount, t.totale) as incasso
      from orders o
      left join discounts_gifts d on d.id = o.discount_gift_id
      cross join lateral totale_conto(o.id) t
     where o.entity_id = p_entity_id
       and o.status in ('chiuso', 'omaggiato')
       and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) between v_dal and v_al
  ),
  reali as (select * from conti where incasso > 0)
  select r.sera,
         count(*)::integer,
         sum(r.incasso),
         coalesce(sum(r.incasso) filter (
           where r.documento_fiscale in ('scontrino', 'fattura')), 0),
         coalesce(sum(r.incasso) filter (
           where r.documento_fiscale is null
              or r.documento_fiscale = 'fattura_da_emettere'), 0),
         coalesce(count(*) filter (
           where r.documento_fiscale is null
              or r.documento_fiscale = 'fattura_da_emettere'), 0)::integer
    from reali r
   group by r.sera
   order by r.sera desc;
end $function$;

-- rete-guardie: conti_senza_documento — il periodo di un conto da documentare e' quello dell'incasso
create or replace function conti_senza_documento(p_entity_id uuid, p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date)
 RETURNS TABLE(order_id uuid, chiuso_il timestamp with time zone, tavolo text, incasso numeric, pagamento text, coperti integer, serata date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select o.id, coalesce(o.incassato_il, o.closed_at), o.table_label,
         coalesce(d.collected_amount, t.totale),
         coalesce(o.payment_method::text, 'non indicato'),
         o.coperti,
         serata_di_servizio(coalesce(o.incassato_il, o.closed_at))
    from orders o
    left join discounts_gifts d on d.id = o.discount_gift_id
    cross join lateral totale_conto(o.id) t
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and (p_dal is null or serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) >= p_dal)
     and (p_al  is null or serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) <= p_al)
     and coalesce(d.collected_amount, t.totale) > 0
     and (o.documento_fiscale is null or o.documento_fiscale = 'fattura_da_emettere')
   order by coalesce(o.incassato_il, o.closed_at) desc;
$function$;

-- rete-guardie: conti_fiscalizzati — il periodo dei conti fiscalizzati e' quello dell'incasso
create or replace function conti_fiscalizzati(p_entity_id uuid, p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date)
 RETURNS TABLE(order_id uuid, chiuso_il timestamp with time zone, serata date, tavolo text, incasso numeric, cliente text, documento text, numero text, emesso_il date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dal date := coalesce(p_dal, date_trunc('month', oggi_a_roma())::date);
  v_al  date := coalesce(p_al, oggi_a_roma());
begin
  if not is_titolare() then
    raise exception 'La quadratura fiscale è riservata al titolare.';
  end if;

  return query
  select o.id,
         coalesce(o.incassato_il, o.closed_at),
         serata_di_servizio(coalesce(o.incassato_il, o.closed_at)),
         o.table_label,
         -- ⚠️ Lo stesso incasso della quadratura: se qui si mostrasse il
         -- valore dei piatti invece di quello che è entrato, un conto
         -- scontato direbbe due numeri diversi in due riquadri della
         -- stessa schermata.
         coalesce(d.collected_amount, t.totale),
         -- ⚠️ Il nome arriva dalla PRENOTAZIONE, che è il legame del
         -- 18/08. Vuoto è normale e non è un difetto: chi entra senza
         -- prenotare non ha un nome, e inventarlo sarebbe peggio.
         r.customer_name,
         o.documento_fiscale,
         o.documento_numero,
         o.documento_emesso_il
    from orders o
    left join discounts_gifts d on d.id = o.discount_gift_id
    left join reservations r on r.id = o.reservation_id
    cross join lateral totale_conto(o.id) t
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and o.documento_fiscale is not null
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) between v_dal and v_al
   order by coalesce(o.incassato_il, o.closed_at) desc;
end $function$;

-- rete-guardie: conti_fiscalizzati_in_ritardo — il ritardo del documento si misura dall'incasso, non dal consumo: un conto incassato tardi non e' «in ritardo» per colpa del differimento
create or replace function conti_fiscalizzati_in_ritardo(p_entity_id uuid, p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date)
 RETURNS TABLE(order_id uuid, tavolo text, serata date, emesso_il date, giorni_dopo integer, incasso numeric, documento text, numero text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dal date := coalesce(p_dal, date_trunc('month', oggi_a_roma())::date);
  v_al  date := coalesce(p_al, oggi_a_roma());
begin
  if not is_titolare() then
    raise exception 'La quadratura fiscale e'' riservata al titolare.';
  end if;

  return query
  select o.id, o.table_label,
         serata_di_servizio(coalesce(o.incassato_il, o.closed_at)), o.documento_emesso_il,
         (o.documento_emesso_il - serata_di_servizio(coalesce(o.incassato_il, o.closed_at)))::integer,
         coalesce(d.collected_amount, t.totale),
         o.documento_fiscale, o.documento_numero
    from orders o
    left join discounts_gifts d on d.id = o.discount_gift_id
    cross join lateral totale_conto(o.id) t
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and o.documento_fiscale in ('scontrino', 'fattura')
     and o.documento_emesso_il is not null
     and o.documento_emesso_il <> serata_di_servizio(coalesce(o.incassato_il, o.closed_at))
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) between v_dal and v_al
   order by coalesce(o.incassato_il, o.closed_at) desc;
end;
$function$;

-- rete-guardie: conti_senza_quadratura — l'elenco dei conti senza quadratura mostra il momento dell'incasso
create or replace function conti_senza_quadratura(p_entity_id uuid)
 RETURNS TABLE(order_id uuid, tavolo text, chiuso_il timestamp with time zone, incassato numeric, quote numeric, differenza numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_titolare() then
    raise exception 'La quadratura degli incassi e'' riservata al titolare.';
  end if;

  return query
  select o.id, o.table_label, coalesce(o.incassato_il, o.closed_at),
         incasso_conto(o.id),
         coalesce((select sum(p.importo) from order_payments p where p.order_id = o.id), 0),
         incasso_conto(o.id)
           - coalesce((select sum(p.importo) from order_payments p where p.order_id = o.id), 0)
    from orders o
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and abs(
           incasso_conto(o.id)
             - coalesce((select sum(p.importo) from order_payments p where p.order_id = o.id), 0)
         ) > 0.01
   order by coalesce(o.incassato_il, o.closed_at) desc;
end;
$function$;

-- rete-guardie: ricavi_non_fiscalizzati — l'anno dei ricavi e' quello dell'incasso
create or replace function ricavi_non_fiscalizzati(p_entity_id uuid, p_anno integer)
 RETURNS TABLE(importo numeric, conti integer, promesse numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_titolare() then
    raise exception 'I numeri fiscali sono riservati al titolare.';
  end if;

  return query
  with conti_anno as (
    select o.documento_fiscale,
           coalesce(d.collected_amount, t.totale) as incasso
      from orders o
      left join discounts_gifts d on d.id = o.discount_gift_id
      cross join lateral totale_conto(o.id) t
     where o.entity_id = p_entity_id
       and o.status in ('chiuso', 'omaggiato')
       and extract(year from serata_di_servizio(coalesce(o.incassato_il, o.closed_at))) = p_anno
  ),
  sospesi as (
    select * from conti_anno
     where incasso > 0
       and (documento_fiscale is null or documento_fiscale = 'fattura_da_emettere')
  )
  select coalesce((select sum(incasso) from sospesi), 0),
         coalesce((select count(*) from sospesi), 0)::integer,
         coalesce((select sum(incasso) from sospesi
                    where documento_fiscale = 'fattura_da_emettere'), 0);
end;
$function$;

-- rete-guardie: pos_in_transito — il POS e' in transito dal giorno dell'incasso, non da quello del consumo
create or replace function pos_in_transito(p_entity_id uuid)
 RETURNS TABLE(lordo numeric, mance numeric, commissioni numeric, netto_atteso numeric, conti integer, avvertenza text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_giorni integer;
  v_comm   numeric;
  v_lordo  numeric;
  v_mance  numeric;
  v_conti  integer;
  v_da     date;
begin
  if not is_titolare() then
    raise exception 'I saldi sono riservati al titolare.';
  end if;

  select i.giorni_accredito_pos, i.commissione_pos_percento
    into v_giorni, v_comm
    from impostazioni_tesoreria i where i.entity_id = p_entity_id;

  v_da := case when v_giorni is null then null else oggi_a_roma() - v_giorni end;

  -- ⚠️ Le QUOTE con carta, non i conti «chiusi con carta»: un conto pagato
  -- meta' e meta' portava zero al POS, e il giorno dell'accredito la
  -- banca avrebbe versato una cifra che il gestionale non aspettava.
  select coalesce(sum(p.importo), 0), count(distinct p.order_id)
    into v_lordo, v_conti
    from order_payments p
    join orders o on o.id = p.order_id
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and p.mezzo = 'carta'
     and (v_da is null or (coalesce(o.incassato_il, o.closed_at) at time zone 'Europe/Rome')::date >= v_da);

  select coalesce(sum(tc.amount), 0) into v_mance
    from tips_collected tc
   where tc.entity_id = p_entity_id
     and tc.mezzo = 'carta'
     and (v_da is null or tc.collected_date >= v_da);

  return query select
    v_lordo,
    v_mance,
    case when v_comm is null then null else round((v_lordo + v_mance) * v_comm, 2) end,
    case when v_comm is null then null else round((v_lordo + v_mance) * (1 - v_comm), 2) end,
    v_conti,
    (case when v_giorni is null
          then 'Non so in quanti giorni accredita la banca, quindi qui c''e'' TUTTO l''incassato con carta, anche quello gia'' arrivato. '
          else 'Incassi con carta degli ultimi ' || v_giorni || ' giorni. ' end)
    || (case when v_comm is null
             then 'E l''importo e'' LORDO: non so quanto trattiene di commissione. Impostali quando la banca risponde (domanda B2).'
             else 'Al netto della commissione del ' || percento(v_comm * 100) || '%.' end)
    || (case when v_mance > 0
             then ' Comprende ' || euro(v_mance)
                  || ' euro di mance: la banca accredita anche quelle, ma non sono ricavi tuoi.'
             else '' end);
end;
$function$;

-- rete-guardie: misure_del_mese — il conto appartiene al mese in cui e' incassato: conti, coperti, ricavi e food cost insieme, cosi' scontrino medio e margine restano coerenti
create or replace function misure_del_mese(p_entity_id uuid, p_anno integer, p_mese integer)
 RETURNS TABLE(coperti numeric, ricavi numeric, food_cost numeric, fissi numeric, omaggi_costo numeric, omaggi_quanti integer, conti_chiusi integer, origine_coperti text, origine_ricavi text, origine_food_cost text, origine_fissi text, ricavi_eventi numeric, eventi_quanti integer, imponibile_eventi numeric, imposta_eventi numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dal  date;
  v_al   date;
  v_cop  numeric;
  v_ric  numeric;
  v_fc   numeric;
  v_fis  numeric;
  v_conti integer;
  v_fatt  numeric;
  v_fatture integer;
  v_fimp  numeric;
  v_fiva  numeric;
  v_causali_marcate integer;
begin
  if not is_titolare() then
    raise exception 'I numeri del mese sono riservati al titolare.';
  end if;

  v_dal := make_date(p_anno, p_mese, 1);
  v_al  := (v_dal + interval '1 month')::date;

  -- I conti chiusi del mese: pagati e omaggiati. Un conto annullato non
  -- e' un mese andato male, e' un tavolo che non ha mangiato.
  select count(*) into v_conti
    from orders o
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) >= v_dal and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) < v_al;

  select coalesce(sum(o.coperti), 0) into v_cop
    from orders o
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) >= v_dal and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) < v_al;

  -- ⚠️ I ricavi sono quello che e' stato INCASSATO, non quello che il
  -- conto valeva: un omaggio vale come il piatto ma incassa zero, e uno
  -- sconto incassa meno. Prenderne il valore pieno gonfierebbe i ricavi
  -- proprio nei mesi in cui si e' regalato di piu'.
  select coalesce(sum(
           case
             when o.discount_gift_id is not null
               then coalesce((select dg.collected_amount from discounts_gifts dg where dg.id = o.discount_gift_id), 0)
             else (select t.totale from totale_conto(o.id) t)
           end), 0)
    into v_ric
    from orders o
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) >= v_dal and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) < v_al;

  -- 🔴 GLI EVENTI SI CONTANO A PARTE (14/11/2026, deciso da Alessio: «gli
  --    eventi si contano con gli eventi, non con lo scontrino medio dei
  --    normali servizi»). Le fatture ai clienti SENZA tavolo (un evento, un
  --    catering) sono qui nella colonna `ricavi_eventi`, alla data della
  --    fattura e col totale, e NON nei `ricavi`: i `ricavi` restano quelli
  --    dei conti di sala, e con loro lo scontrino medio, il confronto col
  --    piano e i mesi congelati.
  --    ⚠️ SOLO senza tavolo: la fattura di un conto è già il conto.
  -- ⚠️ QUALI FATTURE: numerate, senza tavolo, e NON scartate (14/11/2026,
  --    revisione): una scartata non è valida finché non si rimanda, e una
  --    bozza non ha numero. «Da inviare» conta: ha il suo numero e sta per
  --    partire. Totale, imponibile e IVA sono quelli congelati all'emissione.
  select coalesce(sum(fe.totale), 0), count(*), coalesce(sum(fe.imponibile), 0), coalesce(sum(fe.imposta), 0)
    into v_fatt, v_fatture, v_fimp, v_fiva
    from fatture_emesse fe
   where fe.entity_id = p_entity_id
     and fe.order_id is null
     and fe.numero is not null
     and fe.stato in ('da_inviare', 'inviata', 'consegnata', 'messa_a_disposizione')
     and fe.data >= v_dal and fe.data < v_al;

  -- Il food cost vero: quanto e' costata la merce uscita dalla cella per
  -- quei conti. Con il Ricettario vuoto questo resta zero, ed e' proprio
  -- il caso in cui non va scritto zero.
  select coalesce(sum(sc.costo), 0) into v_fc
    from stock_consumptions sc
    join orders o on o.id = sc.order_id
   where o.entity_id = p_entity_id
     and o.status in ('chiuso', 'omaggiato')
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) >= v_dal and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) < v_al;

  select count(*) into v_causali_marcate from cash_causali where conta_nei_fissi and active;
  select coalesce(sum(cm.amount), 0) into v_fis
    from cash_movements cm
    join cash_causali cc on cc.id = cm.causale_id
   where cm.entity_id = p_entity_id
     and cm.direction = 'uscita'
     and cc.conta_nei_fissi
     and cm.movement_date >= v_dal and cm.movement_date < v_al;

  return query select
    case when v_conti > 0 then v_cop end,
    case when v_conti > 0 then v_ric end,
    case when v_fc > 0 then v_fc end,
    case when v_causali_marcate > 0 then v_fis end,
    coalesce((select sum(dg.costo_ingredienti) from discounts_gifts dg
               where dg.entity_id = p_entity_id and dg.type = 'omaggio'
                 and dg.movement_date >= v_dal and dg.movement_date < v_al), 0),
    coalesce((select count(*)::integer from discounts_gifts dg
               where dg.entity_id = p_entity_id and dg.type = 'omaggio'
                 and dg.movement_date >= v_dal and dg.movement_date < v_al), 0),
    v_conti,
    case when v_conti > 0 then 'misurato' else 'assente' end,
    case when v_conti > 0 then 'misurato' else 'assente' end,
    case when v_fc > 0   then 'misurato' else 'assente' end,
    case when v_causali_marcate > 0 then 'misurato' else 'assente' end,
    v_fatt, v_fatture, v_fimp, v_fiva;
end;
$function$;

-- rete-guardie: accoda_scontrino — le dodici ore dello scontrino contano dall'incasso, non dal consumo
create or replace function accoda_scontrino(p_order uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_order   orders%rowtype;
  v_disp    uuid;
  v_tot     record;
  v_righe   jsonb;
  v_somma   numeric(12,2);
  v_pagato  numeric(12,2);
  v_pag     jsonb;
  v_id      uuid;
begin
  -- Solo chi ha un ruolo nel locale (staff o titolare), come le comande.
  if auth.uid() is null or not exists (select 1 from user_roles where user_id = auth.uid()) then
    raise exception 'Operazione consentita solo a chi lavora nel locale.';
  end if;
  perform scadi_lavori_abbandonati();

  -- ⚠️ `for update`: chi riapre il conto o lo richiude aspetta che lo
  --    scontrino sia in coda, e due tocchi insieme passano uno alla volta
  --    (revisione del database, 04/11).
  select * into v_order from orders where id = p_order for update;
  if v_order.id is null then
    raise exception 'Questo conto non c''è più: ricarica la pagina.';
  end if;
  if v_order.status <> 'chiuso' then
    raise exception 'Lo scontrino si fa su un conto chiuso e pagato.';
  end if;
  if coalesce(v_order.incassato_il, v_order.closed_at) < now() - interval '12 hours' then
    raise exception 'Questo conto è stato chiuso o incassato più di dodici ore fa: lo scontrino si fa a mano sul registratore.';
  end if;
  if v_order.discount_gift_id is not null then
    raise exception 'Questo conto ha uno sconto o un omaggio: per ora lo scontrino si fa a mano sul registratore.';
  end if;
  if v_order.documento_fiscale is not null then
    raise exception 'Per questo conto è già segnato un documento fiscale: niente scontrino in più.';
  end if;

  v_disp := registratore_acceso();
  if v_disp is null then
    raise exception 'Nessun registratore acceso nel gestionale: accendilo dalla pagina Stampanti.';
  end if;

  -- 🔴 Prima di tutto il resto, così la frase è quella giusta anche se
  --    poi le righe non tornassero.
  if exists (select 1 from lavori_stampa where order_id = p_order and tipo = 'scontrino' and stato <> 'annullato') then
    raise exception 'Lo scontrino di questo conto è già stato chiesto: guarda come è andata, non rifarlo.';
  end if;

  select * into v_tot from totale_conto(p_order);

  -- Una riga per piatto inviato, col supplemento delle sostituzioni nel
  -- prezzo di ognuno. Un prezzo zero non va sullo scontrino.
  select coalesce(jsonb_agg(jsonb_build_object(
           'descrizione', x.nome, 'quantita', x.quantita, 'prezzo', x.prezzo, 'reparto', 1)
           order by x.ordine), '[]'::jsonb),
         coalesce(sum(x.quantita * x.prezzo), 0)
    into v_righe, v_somma
    from (
      select i.created_at as ordine, i.quantity as quantita,
             (i.unit_price + coalesce((select sum(s.costo_aggiuntivo) from order_item_sostituzioni s
                                        where s.order_item_id = i.id), 0))::numeric(12,2) as prezzo,
             left(case when r.recipe_type = 'finger' then 'bis di ' || r.name
                       else coalesce(nullif(r.name, ''), i.free_text_name, 'Piatto') end, 60) as nome
        from order_items i
        left join recipes r on r.id = i.recipe_id
       where i.order_id = p_order and i.voided_at is null and i.sent_at is not null
    ) x
   where x.prezzo > 0;

  if coalesce(v_tot.coperti, 0) > 0 and coalesce(v_tot.prezzo_coperto, 0) > 0 then
    v_righe := v_righe || jsonb_build_array(jsonb_build_object(
      'descrizione', 'Coperto', 'quantita', v_tot.coperti, 'prezzo', v_tot.prezzo_coperto, 'reparto', 1));
    v_somma := v_somma + v_tot.coperti * v_tot.prezzo_coperto;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('mezzo', p.mezzo, 'importo', p.importo) order by p.created_at), '[]'::jsonb),
         coalesce(sum(p.importo), 0)
    into v_pag, v_pagato
    from order_payments p where p.order_id = p_order;

  if jsonb_array_length(v_righe) = 0 or v_somma <= 0 then
    raise exception 'Questo conto non ha righe da mettere sullo scontrino.';
  end if;
  if jsonb_array_length(v_righe) > 100 then
    raise exception 'Questo conto ha più di 100 righe: per ora lo scontrino si fa a mano sul registratore.';
  end if;
  -- ⚠️ Righe e pagamenti devono tornare al centesimo, e col totale del
  --    conto: altrimenti il registratore scriverebbe un incasso diverso da
  --    quello della cassa (caparra scalata, arrotondamenti).
  if abs(v_somma - v_tot.totale) > 0.005 or abs(v_pagato - v_somma) > 0.005 then
    raise exception 'Le righe fanno %, il pagato %: con una caparra o uno sconto, per ora lo scontrino si fa a mano sul registratore.',
      euro(v_somma), euro(v_pagato);
  end if;

  begin
    insert into lavori_stampa (dispositivo_id, tipo, order_id, contenuto)
    values (v_disp, 'scontrino', p_order,
            jsonb_build_object('tavolo', v_order.table_label, 'righe', v_righe,
                               'pagamenti', v_pag, 'totale', v_somma))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Lo scontrino di questo conto è già stato chiesto: guarda come è andata, non rifarlo.';
  end;
  return v_id;
end $function$;

-- ----------------------------------------------------------------------------
-- L'AVVISO (non il blocco): incassare un conto consumato in un mese o anno gia' chiuso
-- ----------------------------------------------------------------------------
-- I soldi entrano nel giorno dell'incasso, quindi i numeri del mese chiuso NON cambiano. Ma il titolare deve saperlo:
-- quel conto e' consumato in un periodo gia' fotografato. La pagina «Da incassare» mostra questa frase prima di incassare;
-- non impedisce niente. Vuota (null) se non c'e' nulla da dire.
create or replace function avviso_incasso_in_mese_chiuso(p_order_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v_o orders%rowtype;
  v_s date;
begin
  if not (select is_titolare()) then
    raise exception 'L''avviso sull''incasso e'' del titolare.';
  end if;
  select * into v_o from orders where id = p_order_id;
  if v_o.id is null or v_o.status::text <> 'da_incassare' or v_o.closed_at is null then
    return null;
  end if;
  v_s := serata_di_servizio(v_o.closed_at);
  if exists (select 1 from chiusure_annuali ca where ca.entity_id = v_o.entity_id and ca.anno = extract(year from v_s)::int) then
    return format('Questo conto e'' stato consumato il %s e l''anno %s e'' gia'' chiuso: l''incasso entra nel giorno di oggi, i numeri di quell''anno non cambiano.',
                  to_char(v_s, 'DD/MM/YYYY'), extract(year from v_s)::int);
  elsif exists (select 1 from consuntivi_mensili cm where cm.entity_id = v_o.entity_id
                 and cm.anno = extract(year from v_s)::int and cm.mese = extract(month from v_s)::int) then
    return format('Questo conto e'' stato consumato il %s e quel mese e'' gia'' chiuso: l''incasso entra nel giorno di oggi, i numeri di quel mese non cambiano.',
                  to_char(v_s, 'DD/MM/YYYY'));
  end if;
  return null;
end;
$fn$;

comment on function avviso_incasso_in_mese_chiuso(uuid) is
  'Dice (senza bloccare) se il conto da incassare e'' stato consumato in un mese o anno gia'' chiuso. Solo il titolare (30/11/2026).';
revoke all on function avviso_incasso_in_mese_chiuso(uuid) from public, anon, authenticated;
grant execute on function avviso_incasso_in_mese_chiuso(uuid) to authenticated;

-- ============================================================================
-- VERIFICA — si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto  jsonb;
  v_ent   uuid;
  v_tit   uuid;
  v_c     uuid;
  v_ids   text[] := '{}';
  v_n     integer;
  v_r     record;
begin
  v_foto := foto_righe();
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then raise exception 'VERIFICA: nessun titolare, impossibile provare.'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ numeri', 2, 0) returning id into v_c;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  values (v_c, 'VERIFICA piatto', 'cucina', 2, 10, now());
  perform close_order_deferred(v_c);
  perform incassa_conto_differito(v_c, 'contante');
  -- consumato a fine novembre 1995, incassato a inizio dicembre 1995
  update orders set closed_at = timestamptz '1995-11-28 12:00+00', incassato_il = timestamptz '1995-12-03 12:00+00' where id = v_c;

  -- (1) senza documento: compare nel PERIODO DELL'INCASSO, non in quello del consumo
  select count(*) into v_n from conti_senza_documento(v_ent, date '1995-12-01', date '1995-12-10') where order_id = v_c;
  if v_n <> 1 then raise exception 'VERIFICA (1): il conto non compare nel periodo dell''incasso.'; end if;
  select count(*) into v_n from conti_senza_documento(v_ent, date '1995-11-20', date '1995-11-30') where order_id = v_c;
  if v_n <> 0 then raise exception 'VERIFICA (1): il conto compare ancora nel periodo del consumo.'; end if;

  -- (2) la quadratura per giorno: i soldi stanno nel giorno dell'incasso
  select * into v_r from quadratura_fiscale_per_giorno(v_ent, date '1995-11-20', date '1995-12-10') where serata = date '1995-12-03';
  if v_r.serata is null or v_r.incassato < 20 then
    raise exception 'VERIFICA (2): i soldi non sono nel giorno dell''incasso: %', v_r;
  end if;
  if exists (select 1 from quadratura_fiscale_per_giorno(v_ent, date '1995-11-20', date '1995-12-10') where serata = date '1995-11-28') then
    raise exception 'VERIFICA (2): c''e'' ancora una riga nel giorno del consumo.';
  end if;

  -- (3) i numeri del mese: dicembre ha il conto, novembre no
  select * into v_r from misure_del_mese(v_ent, 1995, 12);
  if v_r.conti_chiusi < 1 or v_r.ricavi < 20 then raise exception 'VERIFICA (3): il mese dell''incasso non ha il conto: %', v_r; end if;
  select * into v_r from misure_del_mese(v_ent, 1995, 11);
  if coalesce(v_r.conti_chiusi, 0) <> 0 or coalesce(v_r.ricavi, 0) <> 0 then raise exception 'VERIFICA (3): il mese del consumo ha ancora il conto: %', v_r; end if;

  -- (4) l'avviso: niente da dire su un conto gia' incassato
  if avviso_incasso_in_mese_chiuso(v_c) is not null then
    raise exception 'VERIFICA (4): avviso su un conto non da incassare.';
  end if;

  -- (5) le altre funzioni cambiate compilano e girano come titolare (il risultato non conta: conta che non si rompano)
  perform count(*) from conti_fiscalizzati(v_ent, date '1995-12-01', date '1995-12-10');
  perform count(*) from conti_fiscalizzati_in_ritardo(v_ent, date '1995-12-01', date '1995-12-10');
  perform count(*) from conti_senza_quadratura(v_ent);
  perform count(*) from ricavi_non_fiscalizzati(v_ent, 1995);
  perform count(*) from pos_in_transito(v_ent);
  perform count(*) from quadratura_fiscale(v_ent, date '1995-12-01', date '1995-12-10');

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
  perform pretendi_nessun_residuo(v_foto, 'la verifica dei numeri di cassa al giorno dell''incasso');
  raise notice 'verifica: quadratura, conti da documentare e numeri del mese seguono l''incasso; l''avviso non scatta su un conto incassato';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000004', 'i_numeri_di_cassa_seguono_l_incasso')
on conflict (version) do nothing;
