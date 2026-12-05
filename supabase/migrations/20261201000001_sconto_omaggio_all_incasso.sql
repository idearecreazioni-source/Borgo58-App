-- ============================================================================
-- SCONTO E OMAGGIO ALL'INCASSO DI UN CONTO «DA INCASSARE» — la parte DATABASE — 1/12/2026
-- ============================================================================
--
-- Piano approvato da Alessio il 1/12 (`PIANO_Sconto_omaggio_all_incasso_01-12.md`, «Sì a tutto» alle 7 scelte).
-- Un cliente che ha pagato «in seguito» torna a pagare e il titolare gli fa uno sconto, o gli offre il conto. Oggi nel pannello
-- «Incassa» ci sono solo contanti e carta.
--
-- 🔴 NESSUNA REGOLA NUOVA: stesso registro (`discounts_gifts`), stessa causale OBBLIGATORIA (`cash_causali` di tipo
--    «sconto_omaggio»), stesso controllo del totale che l'operatore ha davanti, stesso stato finale del conto («omaggiato» o
--    «chiuso»), stessa regola della caparra sull'omaggio (torna INTERA in contanti, 27/08).
--
-- ⚠️ PERCHE' UNA FUNZIONE SORELLA E NON `close_order_as_discount_gift` (misurato nel codice):
--   1. quella pretende il conto APERTO: un conto «da incassare» non lo e';
--   2. quella SCARICA IL MAGAZZINO: su un conto «in seguito» il magazzino e' GIA' sceso alla chiusura (`close_order_deferred`).
--      `scarica_magazzino_conto` non scarica due volte (si ferma se `magazzino_scaricato_il` e' pieno), ma qui non va chiamata
--      lo stesso: se lo scarico di allora fosse fallito (`anomalie_scarico`) l'incasso non lo ritenta e non lo nasconde. Che la
--      funzione non la chiami lo prova un test sul testo (`tests/unita/sconto-omaggio-all-incasso-db.test.js`);
--   3. quella RISCRIVE `closed_at`: qui deve restare il momento del consumo; l'incasso si scrive in `incassato_il`.
--
-- Le scelte di Alessio (1/12):
--   · solo il TITOLARE (come l'incasso: lo staff quel conto non lo vede);
--   · sconto = «quanto incassi» (non una percentuale);
--   · caparra sull'OMAGGIO: torna intera in contanti; sullo SCONTO: si scala dal dovuto (la parte che copre il conto e'
--     una quota «caparra», il resto torna in contanti: e' la stessa funzione dell'incasso normale);
--   · il giorno dello sconto o dell'omaggio e' quello dell'INCASSO (`serata_di_servizio()` di adesso: coerente con i numeri
--     di cassa della 20261130000004);
--   · un conto che ha gia' un documento fiscale (fattura da emettere o emessa) NON si sconta e NON si omaggia.
--
-- ⚠️ DUE DIFFERENZE DALLA SALA, DICHIARATE (da dire ad Alessio):
--    (a) SULLO SCONTO CON LA CAPARRA: in Sala `close_order_as_discount_gift` passa sempre zero a `sistema_caparra_del_conto`, quindi
--        anche su uno sconto la caparra tornerebbe intera in contanti. Qui, per scelta di Alessio (1/12), sullo sconto la caparra
--        si SCALA dal dovuto (una quota «caparra» per la parte che copre il conto, il resto in contanti). Sull'omaggio e' uguale.
--    (b) LE QUOTE: in Sala uno sconto non scrive nessuna quota di pagamento
--    (contanti o carta) e quindi il conto compare fra quelli «senza quadratura» (incassato da una parte, quote zero dall'altra).
--    Qui lo SCONTO scrive le quote (contanti, carta, o divise), con la stessa regola di `incassa_conto_differito`: nel pannello
--    «Incassa» il titolare sceglie comunque contanti o carta, e il conto torna alla quadratura. L'omaggio non scrive quote.
--    ⚠️ Lo scontrino sul conto scontato NON esce da solo (come in Sala: `accoda_scontrino` rifiuta un conto con sconto/omaggio:
--    «si fa a mano sul registratore»).
-- ============================================================================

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

comment on function incassa_conto_differito_con_sconto_omaggio(uuid, boolean, numeric, numeric, uuid, text, uuid, uuid, text, text, jsonb, boolean) is
  'Incassa un conto «da incassare» con uno sconto o un omaggio: stesso registro, stessa causale obbligatoria e stesso controllo del totale della Sala, ma senza riscaricare il magazzino e senza toccare l''ora di chiusura. Solo il titolare, una volta sola, mai su un conto con fattura (1/12/2026).';
revoke all on function incassa_conto_differito_con_sconto_omaggio(uuid, boolean, numeric, numeric, uuid, text, uuid, uuid, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function incassa_conto_differito_con_sconto_omaggio(uuid, boolean, numeric, numeric, uuid, text, uuid, uuid, text, text, jsonb, boolean) to authenticated;

-- ============================================================================
-- VERIFICA — su dati finti, si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto   jsonb;
  v_ent    uuid;
  v_tit    uuid;
  v_staff  uuid;
  v_caus   uuid;
  v_res4   uuid;
  v_res5   uuid;
  v_c1     uuid;
  v_c2     uuid;
  v_c3     uuid;
  v_c4     uuid;
  v_c5     uuid;
  v_c6     uuid;
  v_conti  uuid[] := '{}';
  v_dgs    uuid[] := '{}';
  v_dg     uuid;
  v_ids    text[] := '{}';
  v_mag    timestamptz;
  v_chiuso timestamptz;
  v_cons   integer;
  v_n      integer;
  v_r      record;
begin
  v_foto := foto_righe();
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role <> 'titolare' limit 1;
  select id into v_caus from cash_causali where kind = 'sconto_omaggio' and active order by label limit 1;
  if v_tit is null then raise exception 'VERIFICA: nessun titolare, impossibile provare.'; end if;
  if v_caus is null then raise exception 'VERIFICA: nessuna causale di sconto/omaggio, impossibile provare.'; end if;
  if v_staff is null then
    raise notice 'verifica: nessuno staff in questo database: il rifiuto dello staff NON e'' provato qui';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  -- cinque conti da 20,00 (due piatti da 10), tutti chiusi «in seguito»
  insert into reservations (customer_name, reservation_date, reservation_time, party_size, status, source)
  values ('__VERIFICA__ sconto caparra', date '1995-12-15', '20:30', 2, 'confermata', 'interno') returning id into v_res4;
  insert into reservations (customer_name, reservation_date, reservation_time, party_size, status, source)
  values ('__VERIFICA__ omaggio caparra', date '1995-12-16', '20:30', 2, 'confermata', 'interno') returning id into v_res5;

  insert into orders (entity_id, table_label, coperti, coperto_unit_price) values (v_ent, '__VERIFICA__ omaggio', 2, 0) returning id into v_c1;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price) values (v_ent, '__VERIFICA__ sconto', 2, 0) returning id into v_c2;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price) values (v_ent, '__VERIFICA__ fattura', 2, 0) returning id into v_c3;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price, reservation_id) values (v_ent, '__VERIFICA__ sconto caparra', 2, 0, v_res4) returning id into v_c4;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price, reservation_id) values (v_ent, '__VERIFICA__ omaggio caparra', 2, 0, v_res5) returning id into v_c5;
  insert into orders (entity_id, table_label, coperti, coperto_unit_price) values (v_ent, '__VERIFICA__ sconto diviso', 2, 0) returning id into v_c6;
  v_conti := array[v_c1, v_c2, v_c3, v_c4, v_c5, v_c6];
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  select c, 'VERIFICA piatto', 'cucina', 2, 10, now() from unnest(v_conti) as c;

  -- una caparra da 8,00 sulle due prenotazioni (prima di chiudere i conti, come nella vita vera)
  perform registra_caparra(v_res4, 8);
  perform registra_caparra(v_res5, 8);
  perform close_order_deferred(c) from unnest(v_conti) as c;

  -- (1) senza causale: rifiutato; con un totale a schermo sbagliato: rifiutato; mai su un conto con la fattura
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c1, true, 0, 20, null);
    raise exception 'VERIFICA (1): un omaggio senza causale e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (1)%' then raise; end if;
    if sqlerrm not like '%Scegli perch%' then raise exception 'VERIFICA (1): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c1, true, 0, 99, v_caus);
    raise exception 'VERIFICA (1): un totale a schermo sbagliato e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (1)%' then raise; end if;
    if sqlerrm not like '%totale e'' cambiato%' then raise exception 'VERIFICA (1): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  update orders set documento_fiscale = 'fattura_da_emettere' where id = v_c3;
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c3, true, 0, 20, v_caus);
    raise exception 'VERIFICA (1): un omaggio su un conto con la fattura e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (1)%' then raise; end if;
    if sqlerrm not like '%una fattura%' then raise exception 'VERIFICA (1): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c3, false, 15, 20, v_caus, null, null, null, null, 'contante');
    raise exception 'VERIFICA (1): uno sconto su un conto con la fattura e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (1)%' then raise; end if;
    if sqlerrm not like '%una fattura%' then raise exception 'VERIFICA (1): errore diverso da quello atteso: %', sqlerrm; end if;
  end;

  -- (2) lo STAFF non incassa, nemmeno con uno sconto
  if v_staff is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    begin
      perform incassa_conto_differito_con_sconto_omaggio(v_c1, true, 0, 20, v_caus);
      raise exception 'VERIFICA (2): lo staff ha omaggiato un conto da incassare.';
    exception when others then
      if sqlerrm like 'VERIFICA (2)%' then raise; end if;
      if sqlerrm not like '%Solo il titolare%' then raise exception 'VERIFICA (2): errore diverso da quello atteso: %', sqlerrm; end if;
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
  end if;

  -- (3) L'OMAGGIO, senza caparra: stato, registro, magazzino non scaricato due volte, ora di chiusura invariata
  select magazzino_scaricato_il, closed_at into v_mag, v_chiuso from orders where id = v_c1;
  select count(*) into v_cons from stock_consumptions where order_id = v_c1;
  v_dg := incassa_conto_differito_con_sconto_omaggio(v_c1, true, 0, 20, v_caus, 'prova', null, null, 'nota prova');
  v_dgs := v_dgs || v_dg;
  select * into v_r from orders where id = v_c1;
  if v_r.status::text <> 'omaggiato' or v_r.incassato_il is null or v_r.discount_gift_id is distinct from v_dg then
    raise exception 'VERIFICA (3): l''omaggio non ha lasciato lo stato giusto: %', v_r.status;
  end if;
  if v_r.closed_at is distinct from v_chiuso then
    raise exception 'VERIFICA (3): l''omaggio ha riscritto l''ora di chiusura.';
  end if;
  if v_r.magazzino_scaricato_il is distinct from v_mag
     or (select count(*) from stock_consumptions where order_id = v_c1) <> v_cons then
    raise exception 'VERIFICA (3): l''omaggio ha scaricato di nuovo il magazzino.';
  end if;
  select * into v_r from discounts_gifts where id = v_dg;
  if v_r.type::text <> 'omaggio' or v_r.full_amount <> 20 or v_r.collected_amount <> 0 or v_r.causale_id is distinct from v_caus
     or v_r.movement_date is distinct from serata_di_servizio() then
    raise exception 'VERIFICA (3): la riga del registro sconti e omaggi non e'' giusta: %', v_r;
  end if;
  if exists (select 1 from order_payments where order_id = v_c1) then
    raise exception 'VERIFICA (3): un omaggio ha scritto una quota di pagamento.';
  end if;
  if (select esito from chiusure_in_seguito where order_id = v_c1) is distinct from 'omaggiato' then
    raise exception 'VERIFICA (3): il registro dei conti in seguito non dice «omaggiato».';
  end if;
  -- non si incassa due volte
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c1, true, 0, 20, v_caus);
    raise exception 'VERIFICA (3): il conto e'' stato omaggiato due volte.';
  exception when others then
    if sqlerrm like 'VERIFICA (3)%' then raise; end if;
    if sqlerrm not like '%non e'' da incassare%' then raise exception 'VERIFICA (3): errore diverso da quello atteso: %', sqlerrm; end if;
  end;

  -- (4) LO SCONTO, senza caparra: 15,00 su 20,00 in contanti. Chiuso, con la sua quota, e il conto quadra
  select magazzino_scaricato_il, closed_at into v_mag, v_chiuso from orders where id = v_c2;
  v_dg := incassa_conto_differito_con_sconto_omaggio(v_c2, false, 15, 20, v_caus, null, null, null, null, 'contante');
  v_dgs := v_dgs || v_dg;
  select * into v_r from orders where id = v_c2;
  if v_r.status::text <> 'chiuso' or v_r.incassato_il is null or v_r.closed_at is distinct from v_chiuso
     or v_r.magazzino_scaricato_il is distinct from v_mag then
    raise exception 'VERIFICA (4): lo sconto non ha lasciato lo stato giusto.';
  end if;
  select * into v_r from discounts_gifts where id = v_dg;
  if v_r.type::text <> 'sconto' or v_r.full_amount <> 20 or v_r.collected_amount <> 15 then
    raise exception 'VERIFICA (4): la riga del registro non e'' quella dello sconto: %', v_r;
  end if;
  if (select sum(importo) from order_payments where order_id = v_c2 and mezzo = 'contante') is distinct from 15 then
    raise exception 'VERIFICA (4): la quota dello sconto non e'' di 15 in contanti.';
  end if;
  if incasso_conto(v_c2) <> 15 then raise exception 'VERIFICA (4): l''incasso del conto scontato non e'' 15.'; end if;
  select count(*) into v_n from conti_senza_quadratura(v_ent) where order_id = v_c2;
  if v_n <> 0 then raise exception 'VERIFICA (4): il conto scontato risulta senza quadratura.'; end if;
  if (select esito from chiusure_in_seguito where order_id = v_c2) is distinct from 'incassato' then
    raise exception 'VERIFICA (4): il registro dei conti in seguito non dice «incassato».';
  end if;

  -- (5) uno sconto che incassa zero, o piu' del totale, si rifiuta (sul conto 4 che e' ancora da incassare)
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c4, false, 0, 20, v_caus, null, null, null, null, 'contante');
    raise exception 'VERIFICA (5): uno sconto da zero e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (5)%' then raise; end if;
    if sqlerrm not like '%scegli «Omaggio»%' then raise exception 'VERIFICA (5): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c4, false, 25, 20, v_caus, null, null, null, null, 'contante');
    raise exception 'VERIFICA (5): uno sconto piu'' alto del totale e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (5)%' then raise; end if;
    if sqlerrm not like '%non puo'' superare%' then raise exception 'VERIFICA (5): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c4, false, 15, 20, v_caus, null, null, null, null, 'bonifico');
    raise exception 'VERIFICA (5): un mezzo di pagamento inventato e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (5)%' then raise; end if;
    if sqlerrm not like '%Metodo di pagamento non valido%' then raise exception 'VERIFICA (5): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c4, false, 20, 20, v_caus, null, null, null, null, 'contante');
    raise exception 'VERIFICA (5): uno sconto da zero euro e'' passato.';
  exception when others then
    if sqlerrm like 'VERIFICA (5)%' then raise; end if;
    if sqlerrm not like '%meno del totale%' then raise exception 'VERIFICA (5): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  -- una divisione a mano NON puo' inventarsi la caparra
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c4, false, 15, 20, v_caus, null, null, null, null, null,
      '[{"mezzo":"caparra","importo":15}]'::jsonb);
    raise exception 'VERIFICA (5): una quota «caparra» scritta a mano e'' passata.';
  exception when others then
    if sqlerrm like 'VERIFICA (5)%' then raise; end if;
    if sqlerrm not like '%ammessi solo contante e carta%' then raise exception 'VERIFICA (5): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  -- una divisione che non torna al centesimo si rifiuta; una che torna passa (conto 6: 10 contanti + 5 carta = 15)
  begin
    perform incassa_conto_differito_con_sconto_omaggio(v_c6, false, 15, 20, v_caus, null, null, null, null, null,
      '[{"mezzo":"contante","importo":10},{"mezzo":"carta","importo":4}]'::jsonb);
    raise exception 'VERIFICA (5): una divisione che non torna e'' passata.';
  exception when others then
    if sqlerrm like 'VERIFICA (5)%' then raise; end if;
    if sqlerrm not like '%deve tornare al centesimo%' then raise exception 'VERIFICA (5): errore diverso da quello atteso: %', sqlerrm; end if;
  end;
  v_dg := incassa_conto_differito_con_sconto_omaggio(v_c6, false, 15, 20, v_caus, null, null, null, null, null,
    '[{"mezzo":"contante","importo":10},{"mezzo":"carta","importo":5}]'::jsonb);
  v_dgs := v_dgs || v_dg;
  if (select sum(importo) from order_payments where order_id = v_c6) is distinct from 15
     or (select count(*) from order_payments where order_id = v_c6) <> 2 then
    raise exception 'VERIFICA (5): la divisione contanti + carta non e'' stata scritta (10 + 5).';
  end if;
  select count(*) into v_n from conti_senza_quadratura(v_ent) where order_id = v_c6;
  if v_n <> 0 then raise exception 'VERIFICA (5): il conto scontato con la divisione risulta senza quadratura.'; end if;
  if (select status::text from orders where id = v_c4) <> 'da_incassare' or exists (select 1 from discounts_gifts where id in (select discount_gift_id from orders where id = v_c4)) then
    raise exception 'VERIFICA (5): un tentativo rifiutato ha lasciato tracce sul conto.';
  end if;

  -- (6) LO SCONTO CON LA CAPARRA: 15,00 incassati, 8,00 di caparra scalati (quota «caparra»), 7,00 in contanti
  v_dg := incassa_conto_differito_con_sconto_omaggio(v_c4, false, 15, 20, v_caus, null, null, null, null, 'contante', null, true);
  v_dgs := v_dgs || v_dg;
  if (select sum(importo) from order_payments where order_id = v_c4 and mezzo = 'caparra') is distinct from 8
     or (select sum(importo) from order_payments where order_id = v_c4 and mezzo = 'contante') is distinct from 7 then
    raise exception 'VERIFICA (6): la caparra non e'' stata scalata dallo sconto (8 caparra + 7 contanti).';
  end if;
  select count(*) into v_n from conti_senza_quadratura(v_ent) where order_id = v_c4;
  if v_n <> 0 then raise exception 'VERIFICA (6): il conto scontato con la caparra risulta senza quadratura.'; end if;

  -- (7) L'OMAGGIO CON LA CAPARRA: nessuna quota, e la caparra torna INTERA al cliente in contanti (uscita di cassa)
  v_dg := incassa_conto_differito_con_sconto_omaggio(v_c5, true, 0, 20, v_caus, null, null, null, null, null, null, true);
  v_dgs := v_dgs || v_dg;
  if exists (select 1 from order_payments where order_id = v_c5) then
    raise exception 'VERIFICA (7): un omaggio con la caparra ha scritto una quota.';
  end if;
  if (select coalesce(sum(amount), 0) from cash_movements
       where reservation_id = v_res5 and direction = 'uscita'
         and causale_id = (select id from cash_causali where label = 'Caparra restituita')) <> 8 then
    raise exception 'VERIFICA (7): la caparra dell''omaggio non e'' tornata intera al cliente.';
  end if;

  -- (8) l'elenco «Da incassare» non ha piu' nessuno dei conti provati
  select count(*) into v_n from conti_da_incassare() where order_id = any(v_conti) and order_id <> v_c3;
  if v_n <> 0 then raise exception 'VERIFICA (8): un conto incassato compare ancora fra quelli da incassare.'; end if;

  -- Pulizia: per identificativo, dentro l'ordine giusto.
  select coalesce(array_agg(id::text), '{}') into v_ids from order_items where order_id = any(v_conti);
  v_ids := v_ids
        || coalesce((select array_agg(id::text) from order_payments where order_id = any(v_conti)), '{}')
        || coalesce((select array_agg(id::text) from chiusure_in_seguito where order_id = any(v_conti)), '{}')
        || coalesce((select array_agg(id::text) from cash_movements where reservation_id in (v_res4, v_res5)), '{}')
        || (select array_agg(c::text) from unnest(v_conti) as c)
        || (select array_agg(d::text) from unnest(v_dgs) as d)
        || v_res4::text || v_res5::text;
  alter table order_items disable trigger trg_riga_servita;
  perform set_config('borgo58.pulizia_registro', '1', true);
  delete from chiusure_in_seguito where order_id = any(v_conti);
  perform set_config('borgo58.pulizia_registro', '', true);
  delete from anomalie_scarico where order_id = any(v_conti);
  delete from stock_consumptions where order_id = any(v_conti);
  delete from order_items where order_id = any(v_conti);
  delete from order_payments where order_id = any(v_conti);
  update orders set discount_gift_id = null where id = any(v_conti);
  delete from discounts_gifts where id = any(v_dgs);
  -- ⚠️ L'ORDINE NON È LIBERO: `reservation_deposits.movimento_id` punta al movimento di cassa (on delete restrict),
  --    quindi la riga della caparra va tolta PRIMA del movimento (parere del database, 2/12; come la 20260826000018).
  delete from reservation_deposits where reservation_id in (v_res4, v_res5);
  delete from cash_movements where reservation_id in (v_res4, v_res5);
  delete from orders where id = any(v_conti);
  alter table order_items enable trigger trg_riga_servita;
  delete from reservations where id in (v_res4, v_res5);
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica dello sconto e dell''omaggio all''incasso');
  raise notice 'verifica: omaggio e sconto all''incasso con causale, ora di chiusura invariata, caparra (scalata e restituita), divisione dei pagamenti, conto con fattura rifiutato, staff escluso (il magazzino non viene toccato: lo prova il test sul testo)';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261201000001', 'sconto_omaggio_all_incasso')
on conflict (version) do nothing;
