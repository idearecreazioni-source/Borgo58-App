-- LA CAPARRA NON SI SCRIVE A MANO (3/12/2026)
-- La chiusura pagata e l'incasso di un conto «da incassare» accettavano, nella divisione a mano, una quota con mezzo
-- «caparra»: chi chiamava poteva chiudere un conto con una caparra mai versata. Ora solo contante e carta, come nella
-- funzione dello sconto. E la riga della caparra si legge con `for update`. Le tre funzioni sono quelle in vigore, con
-- sole queste aggiunte.

create or replace function sistema_caparra_del_conto(
  p_order_id  uuid,
  p_incassato numeric
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_order    orders%rowtype;
  v_mov      cash_movements%rowtype;
  v_quota    numeric(12,2);
  v_resto    numeric(12,2);
  v_caus     uuid;
  v_uscita   uuid;
begin
  select * into v_order from orders where id = p_order_id;
  if v_order.id is null then
    raise exception 'Conto non trovato';
  end if;
  if v_order.reservation_id is null then
    raise exception 'Su questo conto non c''e'' nessuna caparra da sistemare: non nasce da una prenotazione.';
  end if;

  select * into v_mov from cash_movements
   where reservation_id = v_order.reservation_id
     and causale_id = (select id from cash_causali where label = 'Caparra ricevuta')
   order by created_at limit 1
     for update;  -- 3/12/2026: due incassi insieme non scalano due volte la stessa caparra

  if v_mov.id is null then
    raise exception 'Su questa prenotazione non c''e'' nessuna caparra da sistemare.';
  end if;
  if v_mov.caparra_usata_su_conto is not null and v_mov.caparra_usata_su_conto <> p_order_id then
    raise exception 'Questa caparra di % e'' gia'' stata scalata su un altro conto.', euro(v_mov.amount);
  end if;
  if v_mov.caparra_usata_su_conto = p_order_id then
    raise exception 'Su questo conto la caparra di % e'' gia'' stata sistemata.', euro(v_mov.amount);
  end if;

  v_quota := least(v_mov.amount, greatest(coalesce(p_incassato, 0), 0));
  v_resto := v_mov.amount - v_quota;

  -- La parte che copre il conto: una quota di pagamento, non uno sconto.
  if v_quota > 0 then
    insert into order_payments (order_id, mezzo, importo)
    values (p_order_id, 'caparra', v_quota);
  end if;

  -- ⚠️ QUELLO CHE AVANZA ESCE DAVVERO DAL CASSETTO, e la riga lo dice.
  --    Senza, la cassa del giorno avrebbe un avanzo senza spiegazione — e
  --    l'avanzo di cassa è precisamente ciò che nessuno sa più ricostruire
  --    tre giorni dopo.
  if v_resto > 0 then
    select id into v_caus from cash_causali where label = 'Caparra restituita';
    insert into cash_movements (
      entity_id, direction, amount, movement_date, causale_id, mezzo,
      note, reservation_id, caparra_evento_il
    ) values (
      v_order.entity_id, 'uscita', v_resto, serata_di_servizio(), v_caus, 'cassa',
      'Caparra restituita al cliente, conto ' || coalesce(v_order.table_label, '(senza tavolo)'),
      v_order.reservation_id, v_mov.caparra_evento_il
    ) returning id into v_uscita;
  end if;

  update cash_movements set caparra_usata_su_conto = p_order_id where id = v_mov.id;

  return jsonb_build_object(
    'caparra', v_mov.amount,
    'quota', v_quota,
    'restituito', v_resto,
    'uscita_id', v_uscita,
    'messaggio', case
      when v_resto = 0 then
        'Caparra di ' || euro(v_quota) || ' scalata dal conto.'
      when v_quota = 0 then
        'Caparra di ' || euro(v_mov.amount) || ' restituita per intero al cliente, in contanti.'
      else
        'Caparra di ' || euro(v_mov.amount) || ': ' || euro(v_quota) ||
        ' scalati dal conto e ' || euro(v_resto) || ' restituiti in contanti.'
    end);
end;
$funzione$;

create or replace function close_order_paid(
  p_order_id           uuid,
  p_payment_method     text default null,
  p_coperto_unit_price numeric default null,
  p_pagamenti          jsonb default null,
  p_scala_caparra      boolean default false
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_order     orders%rowtype;
  v_prezzo    numeric(12,2);
  v_incasso   numeric(12,2);
  v_somma     numeric(12,2);
  v_quota     numeric(12,2) := 0;
  v_da_pagare numeric(12,2);
  v_esito     jsonb;
begin
  if auth.uid() is null then
    raise exception 'Operazione consentita solo a un utente autenticato';
  end if;

  select * into v_order from orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Conto non trovato';
  end if;
  if v_order.status <> 'aperto' then
    raise exception 'Questo conto e'' gia'' stato chiuso (stato: %). Ricaricare la schermata.', v_order.status;
  end if;

  v_prezzo := coalesce(
    p_coperto_unit_price,
    v_order.coperto_unit_price,
    (select coperto_price from service_settings where id = 1),
    0
  );

  update orders set
    status             = 'chiuso',
    coperto_unit_price = v_prezzo,
    closed_at          = now()
  where id = p_order_id;

  v_incasso := incasso_conto(p_order_id);

  if p_scala_caparra then
    v_esito := sistema_caparra_del_conto(p_order_id, v_incasso);
    v_quota := (v_esito ->> 'quota')::numeric;
  end if;

  v_da_pagare := v_incasso - v_quota;

  if p_pagamenti is null then
    if p_payment_method is null or p_payment_method not in ('contante', 'carta') then
      raise exception 'Metodo di pagamento non valido: %', coalesce(p_payment_method, '(vuoto)');
    end if;
    if v_da_pagare > 0 then
      insert into order_payments (order_id, mezzo, importo)
      values (p_order_id, p_payment_method, v_da_pagare);
    end if;
  else
    if jsonb_typeof(p_pagamenti) <> 'array' or jsonb_array_length(p_pagamenti) = 0 then
      raise exception 'La divisione del pagamento non contiene nessuna quota.';
    end if;

    -- ⚠️ SOLO CONTANTE E CARTA (3/12/2026): la quota «caparra» la scrive solo `sistema_caparra_del_conto`. Una divisione a
    --    mano non può inventarsi una caparra che non c'è.
    if exists (select 1 from jsonb_array_elements(p_pagamenti) as q where coalesce(q->>'mezzo', '') not in ('contante', 'carta')) then
      raise exception 'Metodo di pagamento non valido nella divisione: sono ammessi solo contante e carta.';
    end if;

    insert into order_payments (order_id, mezzo, importo)
    select p_order_id, q->>'mezzo', (q->>'importo')::numeric
      from jsonb_array_elements(p_pagamenti) as q
     where (q->>'importo')::numeric > 0;

    select coalesce(sum(importo), 0) into v_somma
      from order_payments where order_id = p_order_id;

    -- ⚠️ IL CONTROLLO CHE REGGE TUTTO: le quote devono fare il totale del
    -- conto al centesimo, la quota di caparra compresa.
    if abs(v_somma - v_incasso) > 0.01 then
      raise exception
        'Le quote fanno %, il conto ne fa %: la divisione deve tornare al centesimo.',
        euro(v_somma), euro(v_incasso);
    end if;
  end if;

  perform scarica_magazzino_conto(p_order_id);
end;
$funzione$;

create or replace function incassa_conto_differito(
  p_order_id       uuid,
  p_payment_method text default null,
  p_pagamenti      jsonb default null,
  p_scala_caparra  boolean default false
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_order     orders%rowtype;
  v_incasso   numeric(12,2);
  v_somma     numeric(12,2);
  v_quota     numeric(12,2) := 0;
  v_da_pagare numeric(12,2);
  v_esito     jsonb;
begin
  if auth.uid() is null then
    raise exception 'Operazione consentita solo a un utente autenticato';
  end if;
  if not (select is_titolare()) then
    raise exception 'Solo il titolare incassa un conto da incassare.';
  end if;

  select * into v_order from orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Conto non trovato';
  end if;
  if v_order.status::text <> 'da_incassare' then
    raise exception 'Questo conto non e'' da incassare (stato: %). Forse e'' gia'' stato incassato: ricaricare la schermata.', v_order.status;
  end if;

  update orders set
    status       = 'chiuso',
    incassato_il = now()
  where id = p_order_id;

  v_incasso := incasso_conto(p_order_id);

  if p_scala_caparra then
    v_esito := sistema_caparra_del_conto(p_order_id, v_incasso);
    v_quota := (v_esito ->> 'quota')::numeric;
  end if;

  v_da_pagare := v_incasso - v_quota;

  if p_pagamenti is null then
    if p_payment_method is null or p_payment_method not in ('contante', 'carta') then
      raise exception 'Metodo di pagamento non valido: %', coalesce(p_payment_method, '(vuoto)');
    end if;
    if v_da_pagare > 0 then
      insert into order_payments (order_id, mezzo, importo)
      values (p_order_id, p_payment_method, v_da_pagare);
    end if;
  else
    if jsonb_typeof(p_pagamenti) <> 'array' or jsonb_array_length(p_pagamenti) = 0 then
      raise exception 'La divisione del pagamento non contiene nessuna quota.';
    end if;

    -- ⚠️ SOLO CONTANTE E CARTA (3/12/2026): la quota «caparra» la scrive solo `sistema_caparra_del_conto`. Una divisione a
    --    mano non può inventarsi una caparra che non c'è.
    if exists (select 1 from jsonb_array_elements(p_pagamenti) as q where coalesce(q->>'mezzo', '') not in ('contante', 'carta')) then
      raise exception 'Metodo di pagamento non valido nella divisione: sono ammessi solo contante e carta.';
    end if;

    insert into order_payments (order_id, mezzo, importo)
    select p_order_id, q->>'mezzo', (q->>'importo')::numeric
      from jsonb_array_elements(p_pagamenti) as q
     where (q->>'importo')::numeric > 0;

    select coalesce(sum(importo), 0) into v_somma
      from order_payments where order_id = p_order_id;

    if abs(v_somma - v_incasso) > 0.01 then
      raise exception
        'Le quote fanno %, il conto ne fa %: la divisione deve tornare al centesimo.',
        euro(v_somma), euro(v_incasso);
    end if;
  end if;
end;
$funzione$;

-- E la stessa regola sulla TABELLA: chi scrive direttamente (sito o API) non tocca le quote «caparra». Dentro le funzioni
-- security definer current_user e' il proprietario, quindi le scritture del gestionale passano. Per questo il guardiano
-- NON e' security definer.
create or replace function order_payments_caparra_guardia()
returns trigger
language plpgsql
set search_path = public
as $guardia$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op <> 'DELETE' and new.mezzo = 'caparra' then
      raise exception 'La quota caparra la scrive solo il gestionale.' using errcode = '42501';
    end if;
    if tg_op <> 'INSERT' and old.mezzo = 'caparra' then
      raise exception 'La quota caparra la scrive solo il gestionale.' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$guardia$;
revoke all on function order_payments_caparra_guardia() from public, anon, authenticated;
drop trigger if exists order_payments_caparra_guardia on order_payments;
create trigger order_payments_caparra_guardia
  before insert or update or delete on order_payments
  for each row execute function order_payments_caparra_guardia();

revoke all on function sistema_caparra_del_conto(uuid, numeric) from public, anon, authenticated;
revoke all on function close_order_paid(uuid, text, numeric, jsonb, boolean) from public, anon, authenticated;
grant execute on function close_order_paid(uuid, text, numeric, jsonb, boolean) to authenticated;
revoke all on function incassa_conto_differito(uuid, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function incassa_conto_differito(uuid, text, jsonb, boolean) to authenticated;

-- ============================================================================
-- VERIFICA — su dati finti, si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto  jsonb;
  v_ent   uuid;
  v_tit   uuid;
  v_res   uuid;
  v_ap    uuid;
  v_dif   uuid;
  v_conti uuid[];
  v_ids   text[];
begin
  v_foto := foto_righe();
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then raise exception 'VERIFICA: nessun titolare, impossibile provare.'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  insert into reservations (customer_name, reservation_date, reservation_time, party_size, status, source)
  values ('__VERIFICA__ caparra a mano', date '1995-12-17', '20:30', 2, 'confermata', 'interno') returning id into v_res;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price) values (v_ent, '__VERIFICA__ aperto', 2, 0) returning id into v_ap;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price, reservation_id) values (v_ent, '__VERIFICA__ in seguito', 2, 0, v_res) returning id into v_dif;
  v_conti := array[v_ap, v_dif];
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  select c, 'VERIFICA piatto', 'cucina', 2, 10, now() from unnest(v_conti) as c;
  perform registra_caparra(v_res, 8);
  perform close_order_deferred(v_dif);

  -- (1) la chiusura pagata rifiuta una quota «caparra» scritta a mano, e il conto resta aperto
  begin
    perform close_order_paid(v_ap, null, null, '[{"mezzo":"caparra","importo":20}]'::jsonb);
    raise exception 'VERIFICA (1): una caparra scritta a mano e'' passata alla chiusura.';
  exception when others then
    if sqlerrm like 'VERIFICA (1)%' then raise; end if;
    if sqlerrm not like '%ammessi solo contante e carta%' then raise exception 'VERIFICA (1): errore diverso: %', sqlerrm; end if;
  end;
  if (select status::text from orders where id = v_ap) <> 'aperto' then
    raise exception 'VERIFICA (1): il conto non e'' rimasto aperto.';
  end if;

  -- (2) lo stesso sull'incasso di un conto «da incassare»
  begin
    perform incassa_conto_differito(v_dif, null, '[{"mezzo":"caparra","importo":20}]'::jsonb);
    raise exception 'VERIFICA (2): una caparra scritta a mano e'' passata all''incasso.';
  exception when others then
    if sqlerrm like 'VERIFICA (2)%' then raise; end if;
    if sqlerrm not like '%ammessi solo contante e carta%' then raise exception 'VERIFICA (2): errore diverso: %', sqlerrm; end if;
  end;

  -- (3) la strada giusta resta: caparra scalata dal gestionale (8) piu' il resto diviso a mano (12)
  perform incassa_conto_differito(v_dif, null, '[{"mezzo":"contante","importo":12}]'::jsonb, true);
  if (select sum(importo) from order_payments where order_id = v_dif and mezzo = 'caparra') is distinct from 8
     or (select sum(importo) from order_payments where order_id = v_dif) is distinct from 20 then
    raise exception 'VERIFICA (3): caparra scalata e resto non sono stati scritti (8 + 12).';
  end if;

  -- (4) scritta direttamente nella tabella, da utente vero: rifiutata (inserimento, modifica, cancellazione)
  begin
    set local role authenticated;
    insert into order_payments (order_id, mezzo, importo) values (v_ap, 'caparra', 5);
    raise exception 'VERIFICA (4): una caparra inserita direttamente e'' passata.';
  exception when others then
    if sqlerrm like 'VERIFICA (4)%' then raise; end if;
    if sqlerrm not like '%la scrive solo il gestionale%' then raise exception 'VERIFICA (4): errore diverso: %', sqlerrm; end if;
  end;
  begin
    set local role authenticated;
    update order_payments set importo = 1 where order_id = v_dif and mezzo = 'caparra';
    raise exception 'VERIFICA (4): una caparra modificata direttamente e'' passata.';
  exception when others then
    if sqlerrm like 'VERIFICA (4)%' then raise; end if;
    if sqlerrm not like '%la scrive solo il gestionale%' then raise exception 'VERIFICA (4): errore diverso: %', sqlerrm; end if;
  end;
  begin
    set local role authenticated;
    delete from order_payments where order_id = v_dif and mezzo = 'caparra';
    raise exception 'VERIFICA (4): una caparra cancellata direttamente e'' passata.';
  exception when others then
    if sqlerrm like 'VERIFICA (4)%' then raise; end if;
    if sqlerrm not like '%la scrive solo il gestionale%' then raise exception 'VERIFICA (4): errore diverso: %', sqlerrm; end if;
  end;

  -- Pulizia per identificativo.
  select coalesce(array_agg(id::text), '{}') into v_ids from order_items where order_id = any(v_conti);
  v_ids := v_ids
        || coalesce((select array_agg(id::text) from order_payments where order_id = any(v_conti)), '{}')
        || coalesce((select array_agg(id::text) from chiusure_in_seguito where order_id = any(v_conti)), '{}')
        || coalesce((select array_agg(id::text) from cash_movements where reservation_id = v_res), '{}')
        || (select array_agg(c::text) from unnest(v_conti) as c)
        || v_res::text;
  alter table order_items disable trigger trg_riga_servita;
  perform set_config('borgo58.pulizia_registro', '1', true);
  delete from chiusure_in_seguito where order_id = any(v_conti);
  perform set_config('borgo58.pulizia_registro', '', true);
  delete from anomalie_scarico where order_id = any(v_conti);
  delete from stock_consumptions where order_id = any(v_conti);
  delete from order_items where order_id = any(v_conti);
  delete from order_payments where order_id = any(v_conti);
  delete from reservation_deposits where reservation_id = v_res;
  delete from cash_movements where reservation_id = v_res;
  delete from orders where id = any(v_conti);
  alter table order_items enable trigger trg_riga_servita;
  delete from reservations where id = v_res;
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della caparra scritta a mano');
  raise notice 'verifica: la caparra scritta a mano e'' rifiutata alla chiusura e all''incasso; la caparra scalata dal gestionale funziona';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261203000001', 'la_caparra_non_si_scrive_a_mano')
on conflict (version) do nothing;
