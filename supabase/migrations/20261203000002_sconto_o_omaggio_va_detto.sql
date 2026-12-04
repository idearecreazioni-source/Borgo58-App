-- SCONTO O OMAGGIO VA DETTO (3/12/2026)
-- Con `p_is_gift` vuoto la funzione prendeva il ramo dello sconto e chiudeva il conto senza scrivere nessuna quota.
-- La funzione e' quella della 20261201000001, con la sola aggiunta del rifiuto.
-- ⚠️ SU WORK SI SALTA INSIEME ALLA 20261201000001 (sconto/omaggio fermo fino a gennaio 2027).

do $guardia$
begin
  if not exists (select 1 from applied_migrations where version = '20261201000001') then
    raise exception 'Questa migrazione va insieme alla 20261201000001: se quella si salta, va saltata anche questa.';
  end if;
end $guardia$;

create or replace function incassa_conto_differito_con_sconto_omaggio(
  p_order_id             uuid,
  p_is_gift              boolean,
  p_collected_amount     numeric default 0,
  p_expected_full_amount numeric default null,
  p_causale_id           uuid    default null,
  p_causale_note         text    default null,
  p_customer_id          uuid    default null,
  p_device_id            uuid    default null,
  p_note                 text    default null,
  p_payment_method       text    default null,
  p_pagamenti            jsonb   default null,
  p_scala_caparra        boolean default false
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_utente    uuid := auth.uid();
  v_order     orders%rowtype;
  v_conto     record;
  v_costo     record;
  v_incassato numeric(12,2);
  v_quota     numeric(12,2) := 0;
  v_da_pagare numeric(12,2);
  v_somma     numeric(12,2);
  v_esito     jsonb;
  v_dg_id     uuid;
begin
  if v_utente is null then
    raise exception 'Operazione consentita solo a un utente autenticato';
  end if;
  if not (select is_titolare()) then
    raise exception 'Solo il titolare incassa un conto da incassare.';
  end if;

  -- 3/12/2026: senza dire se e' un omaggio, il conto si chiudeva come sconto SENZA nessuna quota.
  if p_is_gift is null then
    raise exception 'Va detto se e'' uno sconto o un omaggio.';
  end if;

  select * into v_order from orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Conto non trovato';
  end if;
  if v_order.status::text <> 'da_incassare' then
    raise exception 'Questo conto non e'' da incassare (stato: %). Forse e'' gia'' stato incassato: ricaricare la schermata.', v_order.status;
  end if;

  -- Un conto con la fattura (da emettere o gia' emessa) non si sconta e non si omaggia: il documento dice un importo, e
  -- cambiarlo dopo lo renderebbe falso. Si fa prima la fattura giusta, o si incassa il conto com'e'.
  -- ⚠️ ANCHE UNA FATTURA SOLO IN BOZZA (`fatture_emesse.order_id`): il documento esiste prima di valorizzare `documento_fiscale`.
  if v_order.documento_fiscale is not null
     or exists (select 1 from fatture_emesse where order_id = p_order_id) then
    raise exception 'Questo conto ha gia'' una fattura (o la deve avere): non si puo'' scontare o offrire. Incassalo cosi'' com''e''.';
  end if;

  -- ⚠️ La causale si controlla QUI, come in Sala: prima si dice se la cosa esiste, poi se i dati sono completi.
  if p_causale_id is null then
    raise exception 'Scegli perché: uno sconto o un omaggio senza causale, fra un anno, è un numero che nessuno sa spiegare.';
  end if;
  if not exists (select 1 from cash_causali
                  where id = p_causale_id and kind = 'sconto_omaggio' and active) then
    raise exception 'Quella causale non è più fra quelle degli sconti e omaggi: ricarica la schermata.';
  end if;

  select * into v_conto from totale_conto(p_order_id);

  if p_expected_full_amount is not null
     and abs(p_expected_full_amount - v_conto.totale) > 0.01 then
    raise exception 'Il totale e'' cambiato mentre incassavi il conto (a schermo %, ora %). Ricarica e riprova.',
      p_expected_full_amount, v_conto.totale;
  end if;

  if p_is_gift then
    v_incassato := 0;
  else
    v_incassato := coalesce(p_collected_amount, 0);
    if v_incassato <= 0 then
      raise exception 'Uno sconto incassa qualcosa: se il conto e'' offerto per intero, scegli «Omaggio».';
    end if;
    if v_incassato > v_conto.totale then
      raise exception 'L''importo incassato (%) non puo'' superare il totale del conto (%)', v_incassato, v_conto.totale;
    end if;
    -- Uno «sconto» di zero euro non e' uno sconto: farebbe sparire lo scontrino automatico (un conto con sconto lo rifiuta).
    if v_incassato >= v_conto.totale then
      raise exception 'Uno sconto incassa meno del totale (%): se il cliente paga tutto, usa «Incassato in contanti» o «con la carta».', v_conto.totale;
    end if;
  end if;

  -- Il conto passa allo stato finale e porta il suo incasso. `closed_at` NON si tocca: e' il momento del consumo.
  -- ⚠️ IL MAGAZZINO NON SI SCARICA DI NUOVO (e' gia' uscito alla chiusura): quindi nessun `scarica_magazzino_conto` qui.
  select * into v_costo from costo_ingredienti_conto(p_order_id);

  insert into discounts_gifts (
    entity_id, type, full_amount, collected_amount, movement_date,
    causale_id, causale_note, customer_id, device_id, note, created_by,
    costo_ingredienti, righe_valorizzate, righe_senza_costo
  ) values (
    v_order.entity_id,
    case when p_is_gift then 'omaggio' else 'sconto' end::discount_gift_type,
    v_conto.totale,
    v_incassato,
    serata_di_servizio(),
    p_causale_id, left(btrim(p_causale_note), 500), p_customer_id, p_device_id, left(btrim(p_note), 500), v_utente,
    v_costo.costo, coalesce(v_costo.valorizzate, 0), coalesce(v_costo.senza_costo, 0)
  )
  returning id into v_dg_id;

  update orders set
    status           = case when p_is_gift then 'omaggiato' else 'chiuso' end::order_status,
    discount_gift_id = v_dg_id,
    incassato_il     = now()
  where id = p_order_id;

  -- La caparra, se il titolare ha scelto di scalarla. Omaggio: torna INTERA in contanti (zero scalato). Sconto: si scala
  -- dal dovuto (la parte che copre il conto diventa una quota «caparra»), il resto torna in contanti.
  if p_scala_caparra then
    v_esito := sistema_caparra_del_conto(p_order_id, v_incassato);
    v_quota := (v_esito ->> 'quota')::numeric;
  end if;

  -- L'omaggio non scrive quote (non entra niente). Lo sconto le scrive, con la stessa regola dell'incasso normale.
  if not p_is_gift then
    v_da_pagare := v_incassato - v_quota;

    if p_pagamenti is null then
      if v_da_pagare > 0 then
        if p_payment_method is null or p_payment_method not in ('contante', 'carta') then
          raise exception 'Metodo di pagamento non valido: %', coalesce(p_payment_method, '(vuoto)');
        end if;
        insert into order_payments (order_id, mezzo, importo)
        values (p_order_id, p_payment_method, v_da_pagare);
      end if;
    else
      if jsonb_typeof(p_pagamenti) <> 'array' or jsonb_array_length(p_pagamenti) = 0 then
        raise exception 'La divisione del pagamento non contiene nessuna quota.';
      end if;

      -- ⚠️ SOLO CONTANTE E CARTA: la quota «caparra» la scrive solo `sistema_caparra_del_conto` (revisione di sicurezza 1/12):
      --    chi manda una divisione a mano non puo' inventarsi una caparra che non c'e'.
      if exists (select 1 from jsonb_array_elements(p_pagamenti) as q where coalesce(q->>'mezzo', '') not in ('contante', 'carta')) then
        raise exception 'Metodo di pagamento non valido nella divisione: sono ammessi solo contante e carta.';
      end if;

      insert into order_payments (order_id, mezzo, importo)
      select p_order_id, q->>'mezzo', (q->>'importo')::numeric
        from jsonb_array_elements(p_pagamenti) as q
       where (q->>'importo')::numeric > 0;

      select coalesce(sum(importo), 0) into v_somma
        from order_payments where order_id = p_order_id;

      if abs(v_somma - v_incassato) > 0.01 then
        raise exception
          'Le quote fanno %, l''incasso fa %: la divisione deve tornare al centesimo.',
          euro(v_somma), euro(v_incassato);
      end if;
    end if;
  end if;

  return v_dg_id;
end;
$funzione$;

revoke all on function incassa_conto_differito_con_sconto_omaggio(uuid, boolean, numeric, numeric, uuid, text, uuid, uuid, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function incassa_conto_differito_con_sconto_omaggio(uuid, boolean, numeric, numeric, uuid, text, uuid, uuid, text, text, jsonb, boolean) to authenticated;

-- ============================================================================
-- VERIFICA — su dati finti, si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto jsonb;
  v_ent  uuid;
  v_tit  uuid;
  v_caus uuid;
  v_c    uuid;
  v_ids  text[];
begin
  v_foto := foto_righe();
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  select id into v_caus from cash_causali where kind = 'sconto_omaggio' and active order by label limit 1;
  if v_tit is null or v_caus is null then raise exception 'VERIFICA: mancano titolare o causale, impossibile provare.'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  insert into orders (entity_id, table_label, coperti, coperto_unit_price) values (v_ent, '__VERIFICA__ senza scelta', 2, 0) returning id into v_c;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at) values (v_c, 'VERIFICA piatto', 'cucina', 2, 10, now());
  perform close_order_deferred(v_c);

  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c, null, 15, 20, v_caus, null, null, null, null, 'contante');
    raise exception 'VERIFICA: un incasso senza dire se e'' sconto o omaggio e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA:%' then raise; end if;
    if sqlerrm not like '%uno sconto o un omaggio%' then raise exception 'VERIFICA: errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  if (select status::text from orders where id = v_c) <> 'da_incassare' or exists (select 1 from order_payments where order_id = v_c) then
    raise exception 'VERIFICA: il tentativo rifiutato ha lasciato tracce.';
  end if;

  select coalesce(array_agg(id::text), '{}') into v_ids from order_items where order_id = v_c;
  v_ids := v_ids || coalesce((select array_agg(id::text) from chiusure_in_seguito where order_id = v_c), '{}') || v_c::text;
  alter table order_items disable trigger trg_riga_servita;
  perform set_config('borgo58.pulizia_registro', '1', true);
  delete from chiusure_in_seguito where order_id = v_c;
  perform set_config('borgo58.pulizia_registro', '', true);
  delete from anomalie_scarico where order_id = v_c;
  delete from stock_consumptions where order_id = v_c;
  delete from order_items where order_id = v_c;
  delete from orders where id = v_c;
  alter table order_items enable trigger trg_riga_servita;
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica dello sconto senza scelta');
  raise notice 'verifica: senza dire sconto o omaggio il conto resta da incassare';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261203000002', 'sconto_o_omaggio_va_detto')
on conflict (version) do nothing;
