-- Revisione del 9/12, punto 10 e bassi 29 e «giorni negativi».
--  1) «Chiudi senza incasso, con motivo»: solo il titolare, per il cliente che non paghera'. Il conto passa ad annullato:
--     niente ricavo, e come per ogni conto mai incassato niente coperti ne' food cost. Il magazzino resta sceso.
--  2) Una fattura senza tavolo non si numera con una data dentro un mese o un anno gia' chiuso: la fotografia non si rifa'.
--  3) Il nome scritto dopo entra nel registro.
--  4) «Fiscalizzati in ritardo»: solo i documenti usciti DOPO, non quelli usciti prima.
-- rete-guardie: orders_registro_in_seguito — stesse guardie di prima, con in piu' l'esito «senza incasso» e il nome
-- rete-guardie: conti_fiscalizzati_in_ritardo — stesse guardie di prima, cambia solo <> in >

alter table chiusure_in_seguito add column if not exists motivo text;
alter table chiusure_in_seguito drop constraint if exists chiusure_in_seguito_esito_noto;
alter table chiusure_in_seguito add constraint chiusure_in_seguito_esito_noto
  check (esito is null or esito in ('incassato', 'annullato', 'omaggiato', 'riaperto', 'senza_incasso'));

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
       set motivo            = nullif(current_setting('borgo58.senza_incasso', true), ''),
           esito             = case when nullif(current_setting('borgo58.senza_incasso', true), '') is not null then 'senza_incasso'
                               else case new.status::text when 'chiuso' then 'incassato'
                                                     when 'annullato' then 'annullato'
                                                     when 'omaggiato' then 'omaggiato'
                                                     else 'riaperto' end end,
           incassato_il      = case when new.status::text = 'chiuso' then coalesce(new.incassato_il, now()) end,
           incassato_da      = case when new.status::text = 'chiuso' then auth.uid() end,
           importo_incassato = case when new.status::text = 'chiuso' then incasso_conto(new.id) end,
           nome              = coalesce(new.nome_da_incassare, nome)
     where order_id = new.id and esito is null;
  elsif tg_op = 'UPDATE' and new.status::text = 'da_incassare' and new.nome_da_incassare is distinct from old.nome_da_incassare then
    -- Il nome scritto dopo la chiusura entra anche nel registro.
    update chiusure_in_seguito set nome = new.nome_da_incassare where order_id = new.id and esito is null;
  end if;
  return new;
end;
$fn$;

revoke all on function orders_registro_in_seguito() from public, anon, authenticated;

drop trigger if exists orders_registro_in_seguito on orders;
create trigger orders_registro_in_seguito
  after insert or update of status, nome_da_incassare on orders
  for each row execute function orders_registro_in_seguito();

create or replace function chiudi_senza_incasso(p_order_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_o      orders%rowtype;
  v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if not coalesce((select is_titolare()), false) then
    raise exception 'Chiudere un conto senza incasso e'' riservato al titolare.';
  end if;
  if char_length(v_motivo) < 3 then
    raise exception 'Scrivi il motivo: senza, il conto non si chiude.';
  end if;
  select * into v_o from orders where id = p_order_id for update;
  if v_o.id is null or v_o.status::text <> 'da_incassare' then
    raise exception 'Questo conto non e'' (piu'') da incassare. Ricaricare la schermata.';
  end if;
  if v_o.documento_fiscale in ('fattura', 'fattura_da_emettere')
     or exists (select 1 from fatture_emesse where order_id = p_order_id) then
    raise exception 'Per questo conto c''e'' una fattura (o e'' stata chiesta): non si chiude senza incasso. Sentire la commercialista.';
  end if;
  if exists (select 1 from order_payments where order_id = p_order_id) then
    raise exception 'Su questo conto c''e'' gia'' un pagamento scritto.';
  end if;

  -- Una caparra ancora ferma resterebbe senza padrone: prima si sistema quella.
  if exists (select 1 from cash_movements m
              where m.reservation_id = v_o.reservation_id
                and m.causale_id = (select id from cash_causali where label = 'Caparra ricevuta')
                and m.caparra_usata_su_conto is null and m.caparra_trattenuta_il is null) then
    raise exception 'Per la prenotazione di questo conto c''e'' una caparra non ancora usata: incassa il conto scalandola, oppure sistemala prima.';
  end if;

  perform set_config('borgo58.senza_incasso', left(v_motivo, 500), true);
  -- Il motivo resta nel registro (del titolare): sul conto, che lo staff rivede, una frase neutra.
  update orders set status = 'annullato', cancel_reason = 'Chiuso senza incasso' where id = p_order_id;
  perform set_config('borgo58.senza_incasso', '', true);
end;
$fn$;
revoke all on function chiudi_senza_incasso(uuid, text) from public, anon, authenticated;
grant execute on function chiudi_senza_incasso(uuid, text) to authenticated;

create or replace function fattura_mese_chiuso_guardia()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  -- La fattura di un tavolo conta col suo incasso: non c'entra con la data.
  if new.order_id is not null or new.numero is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.numero is not null and old.data is not distinct from new.data then
    return new;
  end if;
  if exists (select 1 from chiusure_annuali where entity_id = new.entity_id and anno = extract(year from new.data)::int)
     or exists (select 1 from consuntivi_mensili where entity_id = new.entity_id
                 and anno = extract(year from new.data)::int and mese = extract(month from new.data)::int) then
    raise exception 'La data della fattura (%) cade in un periodo gia'' chiuso: i suoi soldi non entrerebbero nei numeri. Cambia la data o senti la commercialista.',
      to_char(new.data, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;
revoke all on function fattura_mese_chiuso_guardia() from public, anon, authenticated;

drop trigger if exists fattura_mese_chiuso_guardia on fatture_emesse;
create trigger fattura_mese_chiuso_guardia
  before insert or update of numero, data on fatture_emesse
  for each row execute function fattura_mese_chiuso_guardia();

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
     and o.documento_emesso_il > serata_di_servizio(coalesce(o.incassato_il, o.closed_at))
     and serata_di_servizio(coalesce(o.incassato_il, o.closed_at)) between v_dal and v_al
   order by coalesce(o.incassato_il, o.closed_at) desc;
end;
$function$;

-- VERIFICA — tutto dentro una sotto-transazione che si annulla da sola: nessun residuo.
do $verifica$
declare
  v_ent uuid;
  v_tit uuid;
  v_c   uuid;
  v_r   record;
begin
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_ent is null or v_tit is null then
    raise notice 'verifica saltata: manca la societa'' o il titolare';
    return;
  end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
    insert into orders (entity_id, table_label, coperti, coperto_unit_price)
    values (v_ent, '__VERIFICA__ senza incasso', 1, 0) returning id into v_c;
    insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
    values (v_c, 'VERIFICA piatto', 'cucina', 1, 10, now());
    perform close_order_deferred(v_c);
    update orders set nome_da_incassare = 'Nome scritto dopo' where id = v_c;
    if (select nome from chiusure_in_seguito where order_id = v_c) is distinct from 'Nome scritto dopo' then
      raise exception 'VERIFICA (1): il nome scritto dopo non e'' nel registro.';
    end if;
    begin
      perform chiudi_senza_incasso(v_c, ' ');
      raise exception 'VERIFICA (2): chiuso senza motivo.';
    exception when others then
      if sqlerrm like 'VERIFICA (2)%' then raise; end if;
    end;
    perform chiudi_senza_incasso(v_c, 'Cliente sparito');
    select * into v_r from chiusure_in_seguito where order_id = v_c;
    if v_r.esito is distinct from 'senza_incasso' or v_r.motivo is distinct from 'Cliente sparito'
       or v_r.incassato_il is not null
       or (select status::text from orders where id = v_c) <> 'annullato' then
      raise exception 'VERIFICA (3): chiusura senza incasso non registrata: %', v_r;
    end if;
    raise exception 'FINE_VERIFICA';
  exception when others then
    if sqlerrm <> 'FINE_VERIFICA' then raise; end if;
  end;
  perform set_config('request.jwt.claims', null, true);
end $verifica$;

insert into applied_migrations (version, name)
values ('20261210000003', 'chiusure_e_senza_incasso')
on conflict do nothing;
