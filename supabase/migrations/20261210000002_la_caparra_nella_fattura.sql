-- =====================================================================
-- 20261210000002 — LA CAPARRA NELLA FATTURA SI CONTA UNA VOLTA
-- =====================================================================
-- Revisione di work del 9/12/2026, punto 3: la fattura di un evento non
-- sapeva della caparra gia' versata, e l'incasso scriveva di nuovo l'intero
-- totale. Ora la fattura senza tavolo puo' dichiarare quale caparra scala:
-- l'incasso e' il totale MENO la caparra, e quella caparra e' usata.
-- Il totale della fattura, il file XML e i ricavi NON cambiano (se la
-- caparra sia acconto o confirmatoria lo dira' la commercialista).
--
-- Idempotente.
-- rete-guardie: incassa_fattura_da_movimento_banca — il confronto e' sul residuo
-- rete-guardie: scrivi_incasso_fattura — stesse guardie, l'importo toglie la caparra
-- =====================================================================

alter table fatture_emesse add column if not exists caparra_movimento_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fatture_emesse_caparra_movimento_id_fkey') then
    alter table fatture_emesse add constraint fatture_emesse_caparra_movimento_id_fkey
      foreign key (caparra_movimento_id) references cash_movements(id) on delete restrict;
  end if;
end $$;
comment on constraint fatture_emesse_caparra_movimento_id_fkey on fatture_emesse is
  'Questa caparra e'' gia'' scalata su una fattura: non si toglie finche'' la fattura la dichiara.';
comment on column fatture_emesse.caparra_movimento_id is
  'La caparra gia'' versata che questa fattura scala (10/12/2026). Solo per le fatture senza tavolo.';

create unique index if not exists idx_fatture_emesse_una_caparra
  on fatture_emesse (caparra_movimento_id) where caparra_movimento_id is not null;

-- Quanto resta da incassare: il totale meno la caparra dichiarata.
create or replace function da_incassare_fattura(p_fattura uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $fn$
  select f.totale - coalesce((select m.amount from cash_movements m where m.id = f.caparra_movimento_id), 0)
    from fatture_emesse f where f.id = p_fattura
$fn$;
revoke all on function da_incassare_fattura(uuid) from public, anon, authenticated;

-- La guardia sulla fattura: quale caparra si puo' dichiarare.
create or replace function fattura_caparra_guardia()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_m cash_movements%rowtype;
begin
  if new.caparra_movimento_id is null then
    return new;
  end if;
  if new.order_id is not null then
    raise exception 'La fattura di un tavolo non scala la caparra: la caparra si scala dal conto.' using errcode = 'P0001';
  end if;
  select * into v_m from cash_movements where id = new.caparra_movimento_id for update;
  if v_m.id is null
     or v_m.direction <> 'entrata'
     or v_m.causale_id is distinct from (select id from cash_causali where label = 'Caparra ricevuta') then
    raise exception 'Quella scelta non è una caparra.' using errcode = 'P0001';
  end if;
  if v_m.entity_id is distinct from new.entity_id then
    raise exception 'La caparra e la fattura appartengono a due società diverse.' using errcode = 'P0001';
  end if;
  if v_m.caparra_usata_su_conto is not null then
    raise exception 'Questa caparra è già stata scalata su un conto.' using errcode = 'P0001';
  end if;
  if v_m.caparra_trattenuta_il is not null then
    raise exception 'Questa caparra è stata tenuta perché il cliente non si è presentato.' using errcode = 'P0001';
  end if;
  -- In bozza o dopo uno scarto il totale salvato puo' essere vecchio: si
  -- controlla quando la fattura esce.
  if new.stato not in ('bozza', 'scartata') and new.totale is not null and v_m.amount > new.totale then
    raise exception 'La caparra (%) è più grande della fattura (%): la differenza va restituita al cliente prima, a mano.',
      euro(v_m.amount), euro(new.totale) using errcode = 'P0001';
  end if;
  return new;
end
$fn$;
revoke all on function fattura_caparra_guardia() from public, anon, authenticated;

drop trigger if exists fattura_caparra_guardia on fatture_emesse;
create trigger fattura_caparra_guardia
  before insert or update of caparra_movimento_id, order_id, numero, totale, stato on fatture_emesse
  for each row execute function fattura_caparra_guardia();

-- La guardia sulla caparra: dichiarata su una fattura, non si usa altrove.
create or replace function caparra_gia_in_fattura()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_quale text;
begin
  select coalesce(numero || '/' || anno, 'ancora in bozza') into v_quale
    from fatture_emesse where caparra_movimento_id = old.id;
  if v_quale is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE'
     -- Correggere l'importo dopo falserebbe il saldo gia' calcolato.
     or new.amount is distinct from old.amount
     or (new.caparra_usata_su_conto is not null and old.caparra_usata_su_conto is null)
     or (new.caparra_trattenuta_il is not null and old.caparra_trattenuta_il is null) then
    raise exception 'Questa caparra è già scalata sulla fattura %: toglila prima dalla fattura.', v_quale
      using errcode = 'P0001';
  end if;
  return new;
end
$fn$;
revoke all on function caparra_gia_in_fattura() from public, anon, authenticated;

drop trigger if exists caparra_gia_in_fattura on cash_movements;
create trigger caparra_gia_in_fattura
  before delete or update of amount, caparra_usata_su_conto, caparra_trattenuta_il on cash_movements
  for each row execute function caparra_gia_in_fattura();

-- Le caparre che una fattura puo' scalare.
create or replace function caparre_per_fattura(p_fattura uuid default null)
returns table (movimento_id uuid, importo numeric, evento_il date, cliente text)
language plpgsql
stable
security definer
set search_path = public
as $fn$
begin
  if not is_titolare() then
    raise exception 'Le caparre sono riservate al titolare.';
  end if;
  return query
  select m.id, m.amount::numeric, m.caparra_evento_il, r.customer_name::text
    from cash_movements m
    left join reservations r on r.id = m.reservation_id
   where m.direction = 'entrata'
     and m.causale_id = (select c.id from cash_causali c where c.label = 'Caparra ricevuta')
     and m.caparra_usata_su_conto is null
     and m.caparra_trattenuta_il is null
     and not exists (select 1 from fatture_emesse f
                      where f.caparra_movimento_id = m.id and f.id is distinct from p_fattura)
   order by m.caparra_evento_il desc nulls last
   limit 100;
end
$fn$;
revoke all on function caparre_per_fattura(uuid) from public, anon, authenticated;
grant execute on function caparre_per_fattura(uuid) to authenticated;

-- Dichiarare (o togliere, con null) la caparra di una fattura non ancora uscita.
create or replace function scegli_caparra_fattura(p_fattura uuid, p_movimento uuid)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_stato text;
  v_prima uuid;
begin
  if not is_titolare() then
    raise exception 'Le fatture ai clienti sono riservate al titolare.';
  end if;
  select stato, caparra_movimento_id into v_stato, v_prima from fatture_emesse where id = p_fattura for update;
  if v_stato is null then
    raise exception 'Questa fattura non c''è più: rileggi la pagina.' using errcode = 'P0002';
  end if;
  if v_prima is not distinct from p_movimento then
    return;
  end if;
  if v_stato not in ('bozza', 'scartata') then
    raise exception 'La fattura è già uscita: la caparra si sceglie prima di mandarla.' using errcode = 'P0001';
  end if;
  -- Una scartata puo' avere gia' l'incasso intero: la caparra si conterebbe due volte.
  if exists (select 1 from cash_movements where fattura_emessa_id = p_fattura) then
    raise exception 'Questa fattura ha già il suo incasso: annullalo prima di cambiare la caparra.' using errcode = 'P0001';
  end if;
  update fatture_emesse set caparra_movimento_id = p_movimento where id = p_fattura;
end
$fn$;
revoke all on function scegli_caparra_fattura(uuid, uuid) from public, anon, authenticated;
grant execute on function scegli_caparra_fattura(uuid, uuid) to authenticated;

-- L'incasso: il totale meno la caparra. Se la caparra copre tutto, non si
-- scrive niente (i soldi sono gia' entrati) e torna null.
create or replace function scrivi_incasso_fattura(
  p_fattura uuid, p_mezzo text, p_data date, p_conto uuid, p_riferimento text)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_f      fatture_emesse%rowtype;
  v_nome   text;
  v_caus   uuid;
  v_cm     uuid;
  v_quanto numeric;
begin
  if p_mezzo is null or p_mezzo not in ('cassa', 'banca') then
    raise exception 'Un incasso entra in cassa o in banca.' using errcode = 'P0001';
  end if;
  select * into v_f from fatture_emesse where id = p_fattura for update;
  if not found then
    raise exception 'Questa fattura non esiste.' using errcode = 'P0002';
  end if;
  if v_f.numero is null or v_f.totale is null then
    raise exception 'Una bozza non si incassa: la fattura prende numero e totale quando parte.' using errcode = 'P0001';
  end if;
  if v_f.order_id is not null then
    raise exception 'La fattura % viene dal conto di un tavolo: l''incasso è già quello del conto, non si conta due volte.',
      v_f.numero || '/' || v_f.anno using errcode = 'P0001';
  end if;
  if exists (select 1 from cash_movements where fattura_emessa_id = p_fattura) then
    raise exception 'La fattura % risulta già incassata.', v_f.numero || '/' || v_f.anno using errcode = 'P0001';
  end if;
  v_quanto := da_incassare_fattura(p_fattura);
  if v_quanto <= 0 then
    return null;
  end if;
  select coalesce(nullif(denominazione, ''), btrim(coalesce(nome, '') || ' ' || coalesce(cognome, '')))
    into v_nome from clienti_fattura where id = v_f.cliente_id;
  select id into v_caus from cash_causali where label = 'Incasso fattura' and kind = 'entrata';

  insert into cash_movements (
    entity_id, direction, amount, movement_date, mezzo, conto_id, causale_id,
    tipo_documento, document_reference, riferimento_pagamento, business_purpose, fattura_emessa_id
  ) values (
    v_f.entity_id, 'entrata', v_quanto, coalesce(p_data, v_f.data), p_mezzo,
    case when p_mezzo = 'banca' then p_conto end, v_caus,
    'fattura', v_f.numero || '/' || v_f.anno, nullif(btrim(p_riferimento), ''),
    'Incasso fattura ' || v_f.numero || '/' || v_f.anno || coalesce(' — ' || nullif(v_nome, ''), '')
      || case when v_f.caparra_movimento_id is not null then ' (saldo, tolta la caparra)' else '' end,
    p_fattura
  ) returning id into v_cm;
  return v_cm;
end;
$fn$;
revoke all on function scrivi_incasso_fattura(uuid, text, date, uuid, text) from public, anon, authenticated;

-- Banca: si abbina quello che resta da incassare, non il totale.
create or replace function fatture_da_incassare_per(p_movimento uuid)
returns table (fattura_id uuid, titolo text, importo numeric, data date, punti integer)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_m      movimenti_banca%rowtype;
  v_entita uuid;
  v_testo  text;
begin
  select * into v_m from movimenti_banca where id = p_movimento;
  if not found or v_m.importo <= 0 then
    return;
  end if;
  select entity_id into v_entita from conti_bancari where id = v_m.conto_id;
  v_testo := v_m.descrizione || ' ' || coalesce(v_m.dettagli, '');
  return query
  select fe.id,
         ('Fattura ' || fe.numero || '/' || fe.anno || ' — '
           || coalesce(nullif(c.denominazione, ''), btrim(coalesce(c.nome, '') || ' ' || coalesce(c.cognome, '')))
           || ' del ' || to_char(fe.data, 'DD/MM/YYYY'))::text,
         da_incassare_fattura(fe.id), fe.data, punti_incasso_fattura(fe.id, v_testo)
    from fatture_emesse fe
    join clienti_fattura c on c.id = fe.cliente_id
   where fe.entity_id = v_entita
     and fe.numero is not null
     -- partite davvero: una «da inviare» o una scartata non si incassano da sole
     and fe.stato in ('inviata', 'consegnata', 'messa_a_disposizione')
     and fe.order_id is null
     and da_incassare_fattura(fe.id) = v_m.importo
     and not exists (select 1 from cash_movements cm where cm.fattura_emessa_id = fe.id);
end;
$fn$;

create or replace function incassa_fattura_da_movimento_banca(p_movimento uuid, p_fattura uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_m      movimenti_banca%rowtype;
  v_entita uuid;
  v_f      fatture_emesse%rowtype;
  v_cm     uuid;
begin
  -- Il portiere, scritto qui e non solo dentro l'aiuto comune.
  if not is_titolare() then
    raise exception 'Abbinare i movimenti della banca e'' riservato al titolare.' using errcode = '42501';
  end if;
  v_m := movimento_banca_da_abbinare(p_movimento);
  if v_m.importo <= 0 then
    raise exception 'Questo movimento e'' un''uscita: non incassa una fattura.' using errcode = 'P0001';
  end if;
  select entity_id into v_entita from conti_bancari where id = v_m.conto_id;
  select * into v_f from fatture_emesse where id = p_fattura;
  if not found then
    raise exception 'Fattura non trovata.' using errcode = 'P0002';
  end if;
  if v_f.entity_id is distinct from v_entita then
    raise exception 'La fattura e il conto appartengono a due societa'' diverse.' using errcode = 'P0001';
  end if;
  if da_incassare_fattura(p_fattura) is distinct from v_m.importo then
    raise exception 'Il bonifico e'' di % e della fattura restano da incassare %: non si abbinano importi diversi.',
      euro(v_m.importo), euro(da_incassare_fattura(p_fattura)) using errcode = 'P0001';
  end if;
  v_cm := scrivi_incasso_fattura(p_fattura, 'banca', v_m.data_contabile, v_m.conto_id, v_m.riferimento_banca);
  update movimenti_banca set cash_movement_id = v_cm where id = v_m.id;
  return jsonb_build_object('cash_movement_id', v_cm);
end;
$fn$;

-- Dal tavolo: una caparra gia' in fattura non si scala.
create or replace function caparra_del_conto(p_order_id uuid)
returns table(
  importo        numeric,
  evento_il      date,
  incasso        numeric,
  si_puo_scalare boolean,
  perche_no      text,
  frase          text
)
language plpgsql
stable
security definer
set search_path to 'public'
as $funzione$
declare
  v_res   uuid;
  v_mov   uuid;
  v_imp   numeric;
  v_ev    date;
  v_usata uuid;
  v_inc   numeric;
begin
  if auth.uid() is null then
    raise exception 'Operazione consentita solo a un utente autenticato';
  end if;

  select o.reservation_id into v_res from orders o where o.id = p_order_id;
  if v_res is null then return; end if;

  select m.id, m.amount, m.caparra_evento_il, m.caparra_usata_su_conto
    into v_mov, v_imp, v_ev, v_usata
    from cash_movements m
   where m.reservation_id = v_res
     and m.causale_id = (select id from cash_causali where label = 'Caparra ricevuta')
   order by m.created_at
   limit 1;

  if v_mov is null then return; end if;

  v_inc := incasso_conto(p_order_id);

  if exists (select 1 from fatture_emesse f where f.caparra_movimento_id = v_mov) then
    return query select v_imp, v_ev, v_inc, false, 'gia_in_fattura'::text,
      'Questa caparra di ' || euro(v_imp) || ' è già scalata su una fattura.';
    return;
  end if;

  if v_usata is not null and v_usata <> p_order_id then
    return query select v_imp, v_ev, v_inc, false, 'gia_usata'::text,
      'Questa caparra di ' || euro(v_imp) || ' è già stata scalata su un altro conto.';
  elsif v_usata = p_order_id then
    return query select v_imp, v_ev, v_inc, false, 'gia_scalata_qui'::text,
      'Su questo conto la caparra di ' || euro(v_imp) || ' è già stata sistemata.';
  elsif v_imp > v_inc then
    -- ⚠️ NON È PIÙ UN RIFIUTO: si dice cosa succederà, perché la decisione
    --    che mancava ieri l'ha presa Alessio il 27/08.
    return query select v_imp, v_ev, v_inc, true, null::text,
      'Questo cliente ha versato ' || euro(v_imp) || ' di caparra e il conto fa ' ||
      euro(v_inc) || ': ' || euro(v_inc) || ' vanno sul conto e ' || euro(v_imp - v_inc) ||
      ' tornano a lui in contanti, dalla cassa.';
  else
    return query select v_imp, v_ev, v_inc, true, null::text,
      'Questo cliente ha già versato ' || euro(v_imp) || ' di caparra il ' ||
      to_char(v_ev, 'DD/MM/YYYY') || '. Il conto fa ' || euro(v_inc) ||
      ': da incassare adesso ' || euro(v_inc - v_imp) || '.';
  end if;
end;
$funzione$;

insert into applied_migrations (version, name)
values ('20261210000002', 'la_caparra_nella_fattura') on conflict (version) do nothing;
