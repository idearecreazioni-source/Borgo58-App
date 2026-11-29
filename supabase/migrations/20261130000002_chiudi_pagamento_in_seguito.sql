-- ============================================================================
-- CHIUDI, PAGAMENTO IN SEGUITO — la parte DATABASE — 30/11/2026
-- ============================================================================
--
-- Piano approvato da Alessio il 29/11 (`PIANO_Chiudi_pagamento_in_seguito_29-11.md`): il cliente consuma oggi e paga un
-- altro giorno. Il conto passa allo stato «da incassare»: tavolo libero e magazzino scaricato come oggi, NESSUN incasso,
-- NESSUN movimento di cassa, NESSUNO scontrino.
--
-- 🔴 LE REGOLE DEL PIANO, qui sono nel DATABASE e non nella schermata:
--   1. Lo STAFF puo' chiudere un conto cosi' (anche senza nome: lo completa Alessio).
--   2. Dopo, il conto SPARISCE per lo staff: non lo legge, non lo modifica, non lo incassa, non lo annulla. Oggi nel
--      database lo staff puo' leggere e cambiare qualunque conto (`orders_*_all using (true)`): qui si stringe, con
--      policy RESTRITTIVE (si sommano alle esistenti, non le sostituiscono).
--   3. Solo il titolare vede l'elenco «Da incassare» e solo lui incassa.
--   4. L'incasso non si fa due volte e non scrive un secondo documento: un conto con la fattura non prende uno scontrino,
--      e un conto con lo scontrino non prende una fattura.
--   5. La fattura si puo' emettere ANCHE prima dell'incasso (scelta di Alessio, 29/11): il guardiano delle fatture
--      accetta il conto «da incassare».
--   6. La caparra, se c'e', si scala all'INCASSO e non alla chiusura (alla chiusura non entra nessun soldo).
--
-- ⚠️ QUESTA MIGRAZIONE NON CAMBIA I NUMERI: gli incassi, la cassa, la quadratura e le misure del mese restano come sono
--    (un conto «da incassare» non e' ne' `chiuso` ne' `omaggiato`, quindi non e' un incasso). La data dell'incasso nei
--    calcoli di cassa e' la PR3. Fino ad allora il gesto «Incassa» non va esposto in produzione.
--
-- ⚠️ I NOMI NELLE POLICY: una policy che chiede «esiste un conto da incassare con questo id?» leggerebbe `orders` COME
--    LO STAFF, che quel conto non lo vede: la risposta sarebbe «no» e lascerebbe passare la scrittura. Per questo la
--    domanda la fa una funzione `security definer` (`conto_e_da_incassare`).
--
-- ⚠️ LIMITE DICHIARATO: le RIGHE del conto (`order_items`) e le quote (`order_payments`) restano LEGGIBILI dallo staff:
--    puo' elencare le righe di tutti i conti, anche di quelli da incassare (vede piatti e identificativo del conto, non il
--    nome, non lo stato; il totale lo darebbero le funzioni del conto chiamate con l'id). Si e' stretta la SCRITTURA, non la
--    lettura: una policy di lettura su ogni riga di `order_items` rallenterebbe Cucina e Bar. Le policy di scrittura su
--    order_items sono quasi ridondanti (i trigger vieta_riga_* rifiutano gia' ogni modifica su un conto non aperto) e restano
--    come seconda cintura. Da decidere con Alessio.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Le colonne
-- ----------------------------------------------------------------------------
alter table orders add column if not exists nome_da_incassare text;
alter table orders add column if not exists da_incassare_da   uuid;
alter table orders add column if not exists incassato_il      timestamptz;

alter table orders drop constraint if exists orders_nome_da_incassare_corto;
alter table orders add constraint orders_nome_da_incassare_corto
  check (nome_da_incassare is null or char_length(nome_da_incassare) <= 200);

comment on constraint orders_nome_da_incassare_corto on orders is
  'Il nome di chi paghera'' dopo puo'' avere al massimo 200 caratteri: scrivi un nome o una nota breve.';

comment on column orders.nome_da_incassare is
  'Chi paghera'' dopo (nome o nota), scritto da chi ha chiuso il conto «da incassare». Puo'' restare vuoto: lo completa il titolare (29/11/2026).';
comment on column orders.da_incassare_da is
  'Chi ha chiuso il conto «da incassare» (utente). Resta la traccia anche dopo l''incasso (29/11/2026).';
comment on column orders.incassato_il is
  'Quando i soldi di un conto chiuso «da incassare» sono entrati davvero. Vuoto per i conti incassati alla chiusura (29/11/2026).';

-- ----------------------------------------------------------------------------
-- 2. La domanda «questo conto e'' da incassare?», fuori dalla RLS
-- ----------------------------------------------------------------------------
create or replace function conto_e_da_incassare(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from orders where id = p_order_id and status::text = 'da_incassare');
$$;

comment on function conto_e_da_incassare(uuid) is
  'Il conto e'' «da incassare»? Risponde fuori dalla RLS: la domanda la fanno le policy di order_items e order_payments, e lo staff quel conto non lo vede (29/11/2026).';
revoke all on function conto_e_da_incassare(uuid) from public, anon;
grant execute on function conto_e_da_incassare(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. LE POLICY: lo staff non vede e non tocca un conto da incassare
-- ----------------------------------------------------------------------------
drop policy if exists orders_da_incassare_solo_titolare_select on orders;
create policy orders_da_incassare_solo_titolare_select on orders
  as restrictive for select to authenticated
  using (status::text <> 'da_incassare' or (select is_titolare()));

drop policy if exists orders_da_incassare_solo_titolare_update on orders;
create policy orders_da_incassare_solo_titolare_update on orders
  as restrictive for update to authenticated
  using (status::text <> 'da_incassare' or (select is_titolare()))
  with check (status::text <> 'da_incassare' or (select is_titolare()));

drop policy if exists orders_da_incassare_solo_titolare_insert on orders;
create policy orders_da_incassare_solo_titolare_insert on orders
  as restrictive for insert to authenticated
  with check (status::text <> 'da_incassare' or (select is_titolare()));

drop policy if exists order_items_da_incassare_insert on order_items;
create policy order_items_da_incassare_insert on order_items
  as restrictive for insert to authenticated
  with check (not conto_e_da_incassare(order_id) or (select is_titolare()));
drop policy if exists order_items_da_incassare_update on order_items;
create policy order_items_da_incassare_update on order_items
  as restrictive for update to authenticated
  using (not conto_e_da_incassare(order_id) or (select is_titolare()))
  with check (not conto_e_da_incassare(order_id) or (select is_titolare()));
drop policy if exists order_items_da_incassare_delete on order_items;
create policy order_items_da_incassare_delete on order_items
  as restrictive for delete to authenticated
  using (not conto_e_da_incassare(order_id) or (select is_titolare()));

drop policy if exists order_payments_da_incassare_insert on order_payments;
create policy order_payments_da_incassare_insert on order_payments
  as restrictive for insert to authenticated
  with check (not conto_e_da_incassare(order_id) or (select is_titolare()));
drop policy if exists order_payments_da_incassare_update on order_payments;
create policy order_payments_da_incassare_update on order_payments
  as restrictive for update to authenticated
  using (not conto_e_da_incassare(order_id) or (select is_titolare()))
  with check (not conto_e_da_incassare(order_id) or (select is_titolare()));
drop policy if exists order_payments_da_incassare_delete on order_payments;
create policy order_payments_da_incassare_delete on order_payments
  as restrictive for delete to authenticated
  using (not conto_e_da_incassare(order_id) or (select is_titolare()));

-- ----------------------------------------------------------------------------
-- 4. CHIUDI, PAGAMENTO IN SEGUITO — la puo' fare anche lo staff
-- ----------------------------------------------------------------------------
-- Come `close_order_paid`, ma senza incasso: nessuna quota di pagamento, nessuna caparra scalata, nessun movimento.
-- Il tavolo si libera da solo (il trigger guarda `status = 'aperto'`) e il magazzino scarica come sempre.
-- ⚠️ IL PREZZO DEL COPERTO NON SI PASSA (revisione di sicurezza): sul conto c'e' gia' o si legge dalle impostazioni.
--    Lasciarlo scegliere a chi chiude vorrebbe dire poter abbassare il conto con un numero. Lo ha anche `close_order_paid`
--    (debito di prima, qui non si ripete).
-- ⚠️ SOLO CHI HA UN RUOLO: un utente autenticato qualunque, senza riga in `user_roles`, non chiude il conto di nessuno.
-- ⚠️ UN CONTO CON QUOTE GIA' SCRITTE NON SI CHIUDE «IN SEGUITO»: alla chiusura non entra nessun soldo, e quote preesistenti
--    sporcherebbero l'incasso (una sopra l'altra).
create or replace function close_order_deferred(
  p_order_id uuid,
  p_nome     text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_order  orders%rowtype;
  v_prezzo numeric(12,2);
begin
  if auth.uid() is null then
    raise exception 'Operazione consentita solo a un utente autenticato';
  end if;
  if not exists (select 1 from user_roles where user_id = auth.uid()) then
    raise exception 'Chiudere un conto e'' consentito solo a chi lavora nel locale.';
  end if;

  select * into v_order from orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Conto non trovato';
  end if;
  if v_order.status <> 'aperto' then
    raise exception 'Questo conto e'' gia'' stato chiuso (stato: %). Ricaricare la schermata.', v_order.status;
  end if;
  if exists (select 1 from order_payments where order_id = p_order_id) then
    raise exception 'Su questo conto c''e'' gia'' un pagamento scritto: non si puo'' chiudere «in seguito». Chiamare il titolare.';
  end if;

  v_prezzo := coalesce(
    v_order.coperto_unit_price,
    (select coperto_price from service_settings where id = 1),
    0
  );

  update orders set
    status             = 'da_incassare',
    coperto_unit_price = v_prezzo,
    closed_at          = now(),
    nome_da_incassare  = nullif(left(btrim(coalesce(p_nome, '')), 200), ''),
    da_incassare_da    = auth.uid()
  where id = p_order_id;

  perform scarica_magazzino_conto(p_order_id);
end;
$funzione$;

comment on function close_order_deferred(uuid, text) is
  'Chiude il conto «da incassare»: tavolo libero e magazzino scaricato come alla chiusura normale, ma nessun incasso, nessuna quota, nessuno scontrino. Il nome e'' facoltativo. Lo puo'' fare anche lo staff, mai senza un ruolo (29/11/2026).';
revoke all on function close_order_deferred(uuid, text) from public, anon, authenticated;
grant execute on function close_order_deferred(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4 bis. LA TRACCIA NON LA RISCRIVE LO STAFF (revisione di sicurezza)
-- ----------------------------------------------------------------------------
-- Chi ha chiuso, quando e' stato incassato e il nome da completare sono la traccia del gesto. Dopo l'incasso il conto torna
-- «chiuso» e lo staff lo rivede e lo puo' modificare: senza questo guardiano potrebbe azzerare chi l'ha chiuso. Le funzioni
-- di questa migrazione girano come proprietario (`current_user` non e' `authenticated`) e passano; il titolare passa.
create or replace function orders_tracce_guardia()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  if current_user in ('authenticated', 'anon') and not (select is_titolare()) then
    if new.nome_da_incassare is distinct from old.nome_da_incassare
       or new.da_incassare_da is distinct from old.da_incassare_da
       or new.incassato_il    is distinct from old.incassato_il then
      raise exception 'La traccia di un conto «in seguito» (chi l''ha chiuso, quando e'' stato incassato, il nome) la cambia solo il titolare.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$fn$;

comment on function orders_tracce_guardia() is
  'Chi ha chiuso un conto «in seguito», quando e'' stato incassato e il nome da completare li cambia solo il titolare (29/11/2026).';
revoke all on function orders_tracce_guardia() from public, anon, authenticated;

drop trigger if exists orders_tracce_guardia on orders;
create trigger orders_tracce_guardia
  before update of nome_da_incassare, da_incassare_da, incassato_il on orders
  for each row execute function orders_tracce_guardia();

-- ----------------------------------------------------------------------------
-- 5. INCASSA — solo il titolare, una volta sola
-- ----------------------------------------------------------------------------
-- Le quote si scrivono con la stessa regola di `close_order_paid` (la somma deve fare il totale al centesimo, caparra
-- compresa) e il conto passa a `chiuso` con `incassato_il`. ⚠️ Il magazzino NON si scarica di nuovo (e' gia' uscito alla
-- chiusura) e NON si accoda nessuno scontrino qui: se il conto ha gia' una fattura il documento c'e' (e il database lo
-- difende, vedi il guardiano piu' sotto); se non ce l'ha, lo scontrino lo accoda la schermata come per ogni conto.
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

comment on function incassa_conto_differito(uuid, text, jsonb, boolean) is
  'Incassa un conto «da incassare»: solo il titolare, una volta sola, con le stesse regole di close_order_paid sulle quote. Non scarica il magazzino (gia'' uscito) e non accoda scontrini (29/11/2026).';
revoke all on function incassa_conto_differito(uuid, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function incassa_conto_differito(uuid, text, jsonb, boolean) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. L'ELENCO «DA INCASSARE» — solo il titolare
-- ----------------------------------------------------------------------------
create or replace function conti_da_incassare()
returns table (
  order_id         uuid,
  tavolo           text,
  consumato_il     timestamptz,
  serata           date,
  giorni           integer,
  nome             text,
  coperti          integer,
  importo          numeric,
  piatti           jsonb,
  chiuso_da        uuid,
  chiuso_da_email  text,
  documento_fiscale text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (select is_titolare()) then
    raise exception 'L''elenco dei conti da incassare e'' del titolare.';
  end if;

  return query
  select o.id,
         o.table_label,
         o.closed_at,
         serata_di_servizio(o.closed_at),
         (serata_di_servizio() - serata_di_servizio(o.closed_at))::integer,
         o.nome_da_incassare,
         o.coperti,
         incasso_conto(o.id),
         coalesce((select jsonb_agg(jsonb_build_object(
                          'nome', coalesce(r.name, oi.free_text_name),
                          'quantita', oi.quantity) order by oi.created_at)
                     from order_items oi
                     left join recipes r on r.id = oi.recipe_id
                    where oi.order_id = o.id and oi.voided_at is null), '[]'::jsonb),
         o.da_incassare_da,
         (select u.email::text from auth.users u where u.id = o.da_incassare_da),
         o.documento_fiscale
    from orders o
   where o.status::text = 'da_incassare'
   order by o.closed_at;
end;
$$;

comment on function conti_da_incassare() is
  'L''elenco dei conti consumati e non ancora incassati: da quanti giorni aspettano, i piatti, il nome (o niente: lo completa il titolare), chi li ha chiusi. Solo il titolare (29/11/2026).';
revoke all on function conti_da_incassare() from public, anon, authenticated;
grant execute on function conti_da_incassare() to authenticated;

-- ----------------------------------------------------------------------------
-- 7. UN CONTO «DA INCASSARE» CONTA COME «HA MANGIATO»: la prenotazione diventa servita
-- ----------------------------------------------------------------------------
create or replace function conto_chiuso_prenotazione_servita()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.status::text in ('chiuso', 'da_incassare')
     and old.status is distinct from new.status
     and new.reservation_id is not null then
    update reservations
       set status = 'servita'
     where id = new.reservation_id
       and status = 'confermata';
  end if;
  return new;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- 8. LA FATTURA ANCHE PRIMA DELL'INCASSO (scelta di Alessio, 29/11)
-- ----------------------------------------------------------------------------
-- Identico a `fattura_dal_conto_guardia` (13/11/2026) tranne il primo controllo: accetta il conto chiuso OPPURE da
-- incassare. Un conto aperto o annullato resta rifiutato.
-- rete-guardie: fattura_dal_conto_guardia — il messaggio «Si fattura un conto chiuso e pagato» diventa «Si fattura un conto chiuso (anche da incassare)»: ora accetta anche lo stato da_incassare (scelta di Alessio del 29/11)
create or replace function fattura_dal_conto_guardia()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_o orders%rowtype;
begin
  if new.order_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.order_id is not distinct from old.order_id then
    return new;
  end if;
  select * into v_o from orders where id = new.order_id;
  if not found then
    raise exception 'Il conto del tavolo di questa fattura non esiste più.' using errcode = 'P0001';
  end if;
  if v_o.status::text not in ('chiuso', 'da_incassare') then
    raise exception 'Si fattura un conto chiuso (anche da incassare): questo è %.', v_o.status::text using errcode = 'P0001';
  end if;
  if v_o.documento_fiscale = 'scontrino' then
    raise exception 'Questo conto ha già lo scontrino: una fattura sarebbe un secondo documento per gli stessi soldi.'
      using errcode = 'P0001';
  end if;
  if v_o.documento_fiscale = 'fattura' then
    raise exception 'Questo conto risulta già fatturato (%).', coalesce(v_o.documento_numero, 'senza numero')
      using errcode = 'P0001';
  end if;
  if exists (select 1 from fatture_emesse where order_id = new.order_id and id <> new.id) then
    raise exception 'Per questo conto c''è già una fattura (anche solo in bozza): aprila da «Le fatture».'
      using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;

-- ----------------------------------------------------------------------------
-- 9. UN SOLO DOCUMENTO PER CONTO, e nessuno scontrino su un conto da incassare
-- ----------------------------------------------------------------------------
-- Il caso: la fattura e' gia' uscita e poi arriva l'incasso. Non deve nascere uno scontrino sugli stessi soldi, da nessuna
-- strada (nemmeno da un errore di una schermata futura). Si passa da `null` e da «fattura da emettere» a un documento;
-- da un documento a un altro DIVERSO no. Il gesto che toglie lo scontrino (`scontrino` -> vuoto) resta permesso.
create or replace function orders_documento_guardia()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  if new.status::text = 'da_incassare' and new.documento_fiscale = 'scontrino' then
    raise exception 'Un conto da incassare non ha scontrino: lo scontrino esce quando lo incassi.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    if old.documento_fiscale in ('scontrino', 'fattura')
       and new.documento_fiscale in ('scontrino', 'fattura')
       and new.documento_fiscale <> old.documento_fiscale then
      raise exception 'Questo conto ha già un documento (%): un secondo documento sarebbe un doppione sugli stessi soldi.',
        old.documento_fiscale using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$fn$;

comment on function orders_documento_guardia() is
  'Un conto ha un solo documento (scontrino O fattura) e un conto da incassare non ha scontrino (29/11/2026).';
revoke all on function orders_documento_guardia() from public, anon, authenticated;

drop trigger if exists orders_documento_guardia on orders;
create trigger orders_documento_guardia
  before insert or update of documento_fiscale, status on orders
  for each row execute function orders_documento_guardia();

-- ============================================================================
-- VERIFICA — si annulla da sola, niente residui
-- ============================================================================
-- ⚠️ I permessi dello staff si provano DAVVERO (`set local role authenticated`): da proprietario le policy non si vedono.
--    Se in questo database non c'e' nessuno staff (un ambiente vuoto), quella parte si salta con un avviso e il resto
--    gira con il titolare: meglio una verifica ridotta che una migrazione ferma.
do $verifica$
declare
  v_foto   jsonb;
  v_ent    uuid;
  v_tit    uuid;
  v_staff  uuid;
  v_chi    uuid;
  v_res    uuid;
  v_c      uuid;
  v_c2     uuid;
  v_conti  text[] := '{}';
  v_ids    text[] := '{}';
  v_ids0   text[] := '{}';
  v_s0     numeric;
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
  select coalesce(balance, 0) into v_s0 from v_cash_balance where entity_id = v_ent;

  -- Un conto vero: due piatti da 10 = 20,00, aperto da una prenotazione confermata (data lontana).
  insert into reservations (customer_name, reservation_date, reservation_time, party_size, status, source)
  values ('__VERIFICA__ in seguito', date '1995-12-15', '20:30', 2, 'confermata', 'interno')
  returning id into v_res;
  insert into orders (entity_id, table_label, coperti, reservation_id, coperto_unit_price)
  values (v_ent, '__VERIFICA__ in seguito', 2, v_res, 0) returning id into v_c;
  v_conti := v_conti || v_c::text;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  values (v_c, 'VERIFICA piatto', 'cucina', 2, 10, now());
  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ normale', 1, 0) returning id into v_c2;
  v_conti := v_conti || v_c2::text;

  -- (1) chiude «in seguito» (lo staff, se c'e'), senza nome: riesce
  perform set_config('request.jwt.claims', json_build_object('sub', v_chi, 'role', 'authenticated')::text, true);
  perform close_order_deferred(v_c);
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  if (select status::text from orders where id = v_c) <> 'da_incassare'
     or (select closed_at from orders where id = v_c) is null
     or (select da_incassare_da from orders where id = v_c) is distinct from v_chi
     or (select nome_da_incassare from orders where id = v_c) is not null then
    raise exception 'VERIFICA (1): la chiusura in seguito non ha lasciato lo stato giusto.';
  end if;
  -- (2) nessun incasso, nessuna quota, la cassa non si muove
  if exists (select 1 from order_payments where order_id = v_c) then
    raise exception 'VERIFICA (2): la chiusura in seguito ha scritto una quota di pagamento.';
  end if;
  if (select coalesce(balance, 0) from v_cash_balance where entity_id = v_ent) <> v_s0 then
    raise exception 'VERIFICA (2): la chiusura in seguito ha mosso la cassa.';
  end if;
  -- (3) la prenotazione risulta servita
  if (select status from reservations where id = v_res) <> 'servita' then
    raise exception 'VERIFICA (3): la prenotazione non e'' diventata servita.';
  end if;
  -- (4) non e' un incasso: non compare fra i conti incassati
  if exists (select 1 from orders where id = v_c and status::text in ('chiuso', 'omaggiato')) then
    raise exception 'VERIFICA (4): un conto da incassare risulta incassato.';
  end if;

  -- (4 bis) un conto con quote gia' scritte non si chiude «in seguito»
  insert into order_payments (order_id, mezzo, importo) values (v_c2, 'contante', 5);
  begin
    perform close_order_deferred(v_c2);
    raise exception 'VERIFICA (4 bis): chiuso «in seguito» un conto con quote gia'' scritte.';
  exception when others then
    if sqlerrm like 'VERIFICA (4 bis)%' then raise; end if;
    if sqlerrm not like '%pagamento scritto%' then
      raise exception 'VERIFICA (4 bis): errore diverso da quello atteso: %', sqlerrm;
    end if;
  end;
  select coalesce(array_agg(id::text), '{}') into v_ids0 from order_payments where order_id = v_c2;
  delete from order_payments where order_id = v_c2;

  if v_staff is not null then
    -- (5) LO STAFF non lo legge, non lo cambia, non lo incassa, non ne vede l'elenco
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into v_n from orders where id = v_c;
    if v_n <> 0 then
      reset role;
      raise exception 'VERIFICA (5): lo staff legge un conto da incassare.';
    end if;
    update orders set status = 'annullato' where id = v_c;
    get diagnostics v_n = row_count;
    if v_n <> 0 then
      reset role;
      raise exception 'VERIFICA (5): lo staff ha cambiato un conto da incassare.';
    end if;
    begin
      insert into order_payments (order_id, mezzo, importo) values (v_c, 'contante', 20);
      reset role;
      raise exception 'VERIFICA (5): lo staff ha scritto una quota su un conto da incassare.';
    exception when others then
      reset role;
      if sqlerrm like 'VERIFICA (5)%' then raise; end if;
      if sqlstate <> '42501' then
        raise exception 'VERIFICA (5): errore diverso (%) da quello atteso per la quota dello staff: %', sqlstate, sqlerrm;
      end if;
    end;
    begin
      perform incassa_conto_differito(v_c, 'contante');
      raise exception 'VERIFICA (5): lo staff ha incassato.';
    exception when others then
      if sqlerrm like 'VERIFICA (5)%' then raise; end if;
      if sqlerrm not like '%Solo il titolare%' then
        raise exception 'VERIFICA (5): errore diverso da quello atteso per l''incasso dello staff: %', sqlerrm;
      end if;
    end;
    begin
      perform conti_da_incassare();
      raise exception 'VERIFICA (5): lo staff vede l''elenco.';
    exception when others then
      if sqlerrm like 'VERIFICA (5)%' then raise; end if;
      if sqlerrm not like '%del titolare%' then
        raise exception 'VERIFICA (5): errore diverso da quello atteso per l''elenco dello staff: %', sqlerrm;
      end if;
    end;

    -- (5 bis) lo staff NON porta un conto aperto a «da incassare» con un update diretto (solo la funzione puo')
    set local role authenticated;
    begin
      update orders set status = 'da_incassare' where id = v_c2;
      reset role;
      raise exception 'VERIFICA (5 bis): lo staff ha portato un conto a da_incassare con un update diretto.';
    exception when others then
      reset role;
      if sqlerrm like 'VERIFICA (5 bis)%' then raise; end if;
      if sqlstate <> '42501' then
        raise exception 'VERIFICA (5 bis): errore diverso (%) da quello atteso: %', sqlstate, sqlerrm;
      end if;
    end;
    -- (5 ter) lo staff non riscrive la traccia di un conto (aperto o incassato)
    set local role authenticated;
    begin
      update orders set da_incassare_da = null, incassato_il = now() where id = v_c2;
      reset role;
      raise exception 'VERIFICA (5 ter): lo staff ha riscritto la traccia.';
    exception when others then
      reset role;
      if sqlerrm like 'VERIFICA (5 ter)%' then raise; end if;
      if sqlstate <> '42501' then
        raise exception 'VERIFICA (5 ter): errore diverso (%) da quello atteso: %', sqlstate, sqlerrm;
      end if;
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
  end if;

  -- (6) IL TITOLARE lo vede in elenco: 20,00, oggi (0 giorni), un piatto, chiuso da chi l'ha chiuso
  select * into v_r from conti_da_incassare() where order_id = v_c;
  if v_r.order_id is null or v_r.importo <> 20 or v_r.giorni <> 0 or jsonb_array_length(v_r.piatti) <> 1
     or v_r.chiuso_da is distinct from v_chi then
    raise exception 'VERIFICA (6): l''elenco del titolare non dice il conto giusto: %', v_r;
  end if;

  -- (7) un conto da incassare non puo' avere lo scontrino
  begin
    update orders set documento_fiscale = 'scontrino', documento_emesso_il = oggi_a_roma() where id = v_c;
    raise exception 'VERIFICA (7): un conto da incassare ha preso uno scontrino.';
  exception when others then
    if sqlerrm like 'VERIFICA (7)%' then raise; end if;
    if sqlerrm not like '%non ha scontrino%' then
      raise exception 'VERIFICA (7): errore diverso da quello atteso: %', sqlerrm;
    end if;
  end;

  -- (8) LA FATTURA ANCHE PRIMA DELL'INCASSO: il documento c'e', il conto resta da incassare
  update orders set documento_fiscale = 'fattura', documento_numero = 'V1/1995', documento_emesso_il = date '1995-12-01'
   where id = v_c;
  if (select status::text from orders where id = v_c) <> 'da_incassare' then
    raise exception 'VERIFICA (8): emettere la fattura ha cambiato lo stato del conto.';
  end if;

  -- (9) L'INCASSO: titolare, contanti: 20,00 di quote, status chiuso, incassato_il; il documento resta la fattura
  perform incassa_conto_differito(v_c, 'contante');
  if (select status::text from orders where id = v_c) <> 'chiuso'
     or (select incassato_il from orders where id = v_c) is null
     or (select sum(importo) from order_payments where order_id = v_c) is distinct from 20
     or (select documento_fiscale from orders where id = v_c) <> 'fattura' then
    raise exception 'VERIFICA (9): l''incasso non ha lasciato lo stato giusto.';
  end if;
  if (select closed_at from orders where id = v_c) is null
     or (select da_incassare_da from orders where id = v_c) is distinct from v_chi then
    raise exception 'VERIFICA (9): l''incasso ha perso il momento del consumo o chi aveva chiuso il conto.';
  end if;

  -- (10) NON SI INCASSA DUE VOLTE
  begin
    perform incassa_conto_differito(v_c, 'contante');
    raise exception 'VERIFICA (10): il conto e'' stato incassato due volte.';
  exception when others then
    if sqlerrm like 'VERIFICA (10)%' then raise; end if;
    if sqlerrm not like '%non e'' da incassare%' then
      raise exception 'VERIFICA (10): errore diverso da quello atteso: %', sqlerrm;
    end if;
  end;

  -- (11) CON LA FATTURA, NIENTE SCONTRINO: un altro documento sullo stesso conto si rifiuta
  begin
    update orders set documento_fiscale = 'scontrino' where id = v_c;
    raise exception 'VERIFICA (11): un conto con la fattura ha preso uno scontrino.';
  exception when others then
    if sqlerrm like 'VERIFICA (11)%' then raise; end if;
    if sqlerrm not like '%ha già un documento%' then
      raise exception 'VERIFICA (11): errore diverso da quello atteso: %', sqlerrm;
    end if;
  end;

  -- (12) il giro normale non e' toccato: uno staff cambia ancora un conto APERTO
  if v_staff is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    set local role authenticated;
    update orders set coperti = 2 where id = v_c2;
    get diagnostics v_n = row_count;
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
    if v_n <> 1 then
      raise exception 'VERIFICA (12): lo staff non puo'' piu'' cambiare un conto aperto.';
    end if;
  end if;

  -- Pulizia: per identificativo, dentro l'ordine giusto.
  select coalesce(array_agg(id::text), '{}') into v_ids from order_items where order_id::text = any(v_conti);
  v_ids := v_ids0 || v_ids || coalesce((select array_agg(id::text) from order_payments where order_id::text = any(v_conti)), '{}')
                 || v_conti || v_res::text;
  alter table order_items disable trigger trg_riga_servita;
  delete from anomalie_scarico where order_id::text = any(v_conti);
  delete from stock_consumptions where order_id::text = any(v_conti);
  delete from order_items where order_id::text = any(v_conti);
  delete from order_payments where order_id::text = any(v_conti);
  delete from orders where id::text = any(v_conti);
  alter table order_items enable trigger trg_riga_servita;
  delete from reservations where id = v_res;
  delete from deleted_records where record_id = any(v_ids);

  if (select coalesce(balance, 0) from v_cash_balance where entity_id = v_ent) <> v_s0 then
    raise exception 'VERIFICA: il saldo di cassa non e'' tornato a quello di partenza.';
  end if;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del pagamento in seguito');
  raise notice 'verifica: chiusura in seguito, staff escluso, traccia protetta, incasso del titolare, fattura prima o dopo, nessun secondo documento';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000002', 'chiudi_pagamento_in_seguito')
on conflict (version) do nothing;
