-- Due cose rimaste dalla 20261210000003, viste dai Controlli:
--  1) il portiere di «chiudi senza incasso» va scritto nella forma che la rete dei permessi riconosce;
--  2) il vincolo sugli esiti, ricreato, aveva perso la sua spiegazione in italiano.
-- rete-guardie: chiudi_senza_incasso — stesso controllo del titolare, scritto come nelle altre funzioni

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
  if not (select is_titolare()) then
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

comment on constraint chiusure_in_seguito_esito_noto on chiusure_in_seguito is
  'Come e'' finito il conto: incassato, annullato, omaggiato, riaperto, chiuso senza incasso. Vuoto finche'' il conto aspetta ancora.';

-- VERIFICA
do $verifica$
begin
  if obj_description((select oid from pg_constraint where conname = 'chiusure_in_seguito_esito_noto'), 'pg_constraint') is null then
    raise exception 'VERIFICA: il vincolo e'' ancora muto.';
  end if;
  if not gesto_del_portiere(pg_get_functiondef('chiudi_senza_incasso(uuid, text)'::regprocedure)) then
    raise exception 'VERIFICA: la rete non riconosce il controllo del titolare.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261210000004', 'il_portiere_del_senza_incasso')
on conflict do nothing;
