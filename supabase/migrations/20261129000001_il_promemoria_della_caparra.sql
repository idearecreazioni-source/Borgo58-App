-- ============================================================================
-- IL PROMEMORIA DELLA CAPARRA — 29/11/2026
-- ============================================================================
--
-- Il foglio A4 «Promemoria caparra» che Alessio stampa dal preventivo
-- dell'evento (piano approvato il 29/11): cosa e' stato accordato, il totale, la
-- caparra versata, il residuo. Questa e' la sola parte DATABASE: una lettura.
--
-- ⚠️ SOLA LETTURA, e per costruzione: `stable`, nessun insert, nessun update.
--    Non registra la caparra, non muove la cassa, non scrive il registro dei
--    fogli (`registra_foglio_preventivo` non c'entra).
--
-- ⚠️ COMPOSTO QUI E NON NELLA SCHERMATA, come `foglio_preventivo`: il foglio
--    viaggia (carta, timbro, firma) e il totale, la caparra e il residuo non
--    devono avere due definizioni. Il residuo si calcola in UN posto.
--
-- 🔴 NESSUN COSTO qui dentro. Come `foglio_preventivo`: `prezzo_preventivo`
--    restituisce anche costo_cibo, costo_cibo_a_persona, extra_totale e
--    l'avvertenza col food cost, e nessuno di quelli entra in questo foglio.
--
-- 🔴 «VUOTO NON E' ZERO». Se non c'e' una caparra da mettere su carta la
--    funzione NON inventa uno zero: risponde `pronto = false` e dice perche'.
--    I motivi: preventivo non ancora accettato (nessuna prenotazione), nessuna
--    caparra registrata, caparra gia' scalata da un conto, caparra tenuta per
--    un no-show, prezzo mancante, caparra piu' alta del totale.
--
-- ⚠️ LA DATA DEL VERSAMENTO NON ESISTE COME DATO VERO: il gestionale salva il
--    giorno di SERVIZIO in cui la caparra e' stata registrata (`movement_date`).
--    Qui si chiama `registrata_il`, e il foglio dice «registrata il…».
--
-- ⚠️ LA VERSIONE: la caparra sta sulla prenotazione, che e' una sola per tutta
--    la catena delle versioni di un preventivo. Il foglio usa l'ULTIMA versione
--    accettata di quella prenotazione (cliente, data, persone, menu, totale),
--    qualunque versione sia aperta a schermo. Dice quale (`versione_id`).
--
-- Non richiede `valido_fino_al` (a differenza del foglio del preventivo): qui il
-- preventivo e' gia' accettato.
-- ============================================================================

create or replace function promemoria_caparra(p_preventivo_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_p        preventivi%rowtype;
  v_res      uuid;
  v_v        preventivi%rowtype;
  v_cap      jsonb;
  v_mov      cash_movements%rowtype;
  v_prezzo   record;
  v_totale   numeric;
  v_importo  numeric;
  v_menu     jsonb;
  v_extra    jsonb;
begin
  if not (select is_titolare()) then
    raise exception 'Il promemoria della caparra e'' del titolare.';
  end if;

  select * into v_p from preventivi where id = p_preventivo_id;
  if not found then raise exception 'Questo preventivo non esiste.'; end if;

  -- La prenotazione di questo preventivo o di un suo antenato (come accetta_preventivo).
  with recursive catena as (
    select id, versione_di, reservation_id, 1 as passo from preventivi where id = p_preventivo_id
    union all
    select p.id, p.versione_di, p.reservation_id, c.passo + 1
      from preventivi p join catena c on p.id = c.versione_di
     where c.passo < 50
  )
  select c.reservation_id into v_res
    from catena c where c.reservation_id is not null order by c.passo limit 1;

  if v_res is null then
    return jsonb_build_object(
      'pronto', false, 'motivo', 'non_accettato',
      'motivo_testo', 'Il preventivo non e'' ancora accettato: senza una prenotazione non c''e'' nessuna caparra da mettere su carta.');
  end if;

  -- L'ultima versione ACCETTATA di quella prenotazione.
  select * into v_v from preventivi
   where reservation_id = v_res and stato = 'accettato'
   order by accettato_il desc nulls last, created_at desc limit 1;
  if not found then
    -- Nessuna versione accettata: l'evento e' stato annullato (il trigger porta i preventivi ad «annullato»).
    -- Il foglio NON ripiega sulla versione aperta a schermo: potrebbe essere una bozza con persone e prezzo
    -- diversi, e direbbe cose che nessuno ha accordato.
    return jsonb_build_object(
      'pronto', false, 'motivo', 'evento_annullato',
      'motivo_testo', 'Questo evento non ha piu'' nessuna versione accettata (annullato?): il promemoria direbbe una cosa non piu'' vera.');
  end if;

  v_cap := stato_caparra(v_res);
  if not coalesce((v_cap->>'c_e')::boolean, false) then
    return jsonb_build_object(
      'pronto', false, 'motivo', 'nessuna_caparra',
      'motivo_testo', 'La caparra non e'' ancora registrata: registrala nella prenotazione e poi stampa il promemoria.');
  end if;
  if nullif(v_cap->>'usata_su_conto', '') is not null then
    return jsonb_build_object(
      'pronto', false, 'motivo', 'caparra_usata',
      'motivo_testo', 'Questa caparra e'' gia'' stata scalata da un conto: il promemoria direbbe una cosa non piu'' vera.');
  end if;
  if nullif(v_cap->>'tenuta_il', '') is not null then
    return jsonb_build_object(
      'pronto', false, 'motivo', 'caparra_tenuta',
      'motivo_testo', 'Questa caparra e'' stata tenuta (cliente non presentato): il promemoria direbbe una cosa non piu'' vera.');
  end if;

  select * into v_mov from cash_movements where id = (v_cap->>'movimento_id')::uuid;

  select * into v_prezzo from prezzo_preventivo(v_v.id);
  if v_prezzo.prezzo_a_persona is null or v_prezzo.prezzo_a_persona <= 0 then
    return jsonb_build_object(
      'pronto', false, 'motivo', 'senza_prezzo',
      'motivo_testo', 'Manca il prezzo a persona del preventivo: senza non c''e'' un totale da scrivere.');
  end if;

  v_totale  := round(v_prezzo.prezzo_a_persona * v_v.persone, 2);
  v_importo := round((v_cap->>'importo')::numeric, 2);

  if v_importo > v_totale then
    return jsonb_build_object(
      'pronto', false, 'motivo', 'caparra_oltre_il_totale',
      'motivo_testo', 'La caparra registrata e'' piu'' alta del totale del preventivo: controlla l''importo prima di stampare.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('nome', r.name) order by pr.posizione), '[]'::jsonb)
    into v_menu
    from preventivo_righe pr join recipes r on r.id = pr.recipe_id
   where pr.preventivo_id = v_v.id and pr.natura = 'cibo';

  select coalesce(jsonb_agg(jsonb_build_object(
           'descrizione', pr.descrizione,
           'quantita', pr.quantita,
           'importo', round(pr.prezzo * pr.quantita, 2)
         ) order by pr.posizione), '[]'::jsonb)
    into v_extra
    from preventivo_righe pr
   where pr.preventivo_id = v_v.id and pr.natura = 'extra';

  -- 🔴 Nessun costo in questo oggetto. Una prova controlla le chiavi.
  return jsonb_build_object(
    'pronto',           true,
    'versione_id',      v_v.id,
    'cliente',          v_v.cliente_nome,
    'data_evento',      v_v.data_evento,
    'ora_evento',       v_v.ora_evento,
    'persone',          v_v.persone,
    'menu',             v_menu,
    'extra',            v_extra,
    'prezzo_a_persona', v_prezzo.prezzo_a_persona,
    'totale',           v_totale,
    'caparra',          v_importo,
    'registrata_il',    v_mov.movement_date,
    'residuo',          round(v_totale - v_importo, 2)
  );
end;
$$;

comment on function promemoria_caparra(uuid) is
  'I dati del foglio «Promemoria caparra» di un evento (29/11/2026): cliente, data, menu, totale, caparra, residuo. SOLA LETTURA e solo titolare; nessun costo. Se non c''e'' una caparra da mettere su carta risponde pronto=false e dice perche'' (preventivo non accettato, nessuna caparra, caparra usata o tenuta, prezzo mancante, caparra oltre il totale): vuoto non e'' zero.';

revoke all on function promemoria_caparra(uuid) from public, anon, authenticated;
grant execute on function promemoria_caparra(uuid) to authenticated;

-- ============================================================================
-- VERIFICA — si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto  jsonb;
  v_tit   uuid;
  v_ent   uuid;
  v_res   uuid;
  v_pA    uuid;
  v_pB    uuid;
  v_r     jsonb;
  v_mov   text;
  v_s0    numeric;
  v_chiavi text;
  v_ids   text[];
begin
  v_foto := foto_righe();
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then raise exception 'VERIFICA: nessun titolare, impossibile provare.'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
  select coalesce(balance, 0) into v_s0 from v_cash_balance where entity_id = v_ent;

  -- Un evento finto: prenotazione + preventivo accettato con prezzo scritto a mano (nessuna ricetta serve).
  insert into reservations (type, status, source, customer_name, reservation_date, reservation_time, party_size)
  values ('evento', 'confermata', 'interno', '__VERIFICA__ promemoria', date '1995-12-10', '20:00', 20)
  returning id into v_res;

  insert into preventivi (entity_id, cliente_nome, data_evento, ora_evento, persone, stato,
                          prezzo_a_persona_scavalcato, reservation_id, accettato_il)
  values (v_ent, '__VERIFICA__ promemoria', date '1995-12-10', '20:00', 20, 'accettato', 50, v_res, now())
  returning id into v_pA;

  -- (1) senza caparra: non pronto, motivo nessuna_caparra
  v_r := promemoria_caparra(v_pA);
  if (v_r->>'pronto')::boolean or v_r->>'motivo' <> 'nessuna_caparra' then
    raise exception 'VERIFICA (1): senza caparra doveva dire nessuna_caparra, ha detto %', v_r;
  end if;

  -- (2) con caparra 300: pronto, totale 1000, residuo 700, registrata oggi
  v_mov := (registra_caparra(v_res, 300)->>'movimento_id');
  v_r := promemoria_caparra(v_pA);
  if not (v_r->>'pronto')::boolean
     or (v_r->>'totale')::numeric <> 1000
     or (v_r->>'caparra')::numeric <> 300
     or (v_r->>'residuo')::numeric <> 700
     or (v_r->>'persone')::int <> 20
     or (v_r->>'registrata_il')::date is distinct from serata_di_servizio() then
    raise exception 'VERIFICA (2): il promemoria con caparra non quadra: %', v_r;
  end if;

  -- (3) NESSUN COSTO nelle chiavi
  select string_agg(k, ',') into v_chiavi from jsonb_object_keys(v_r) k
   where k ~* '(costo|food|margine|avvertenza|extra_totale)';
  if v_chiavi is not null then
    raise exception 'VERIFICA (3): il promemoria porta chiavi di costo: %', v_chiavi;
  end if;

  -- (4) una versione nuova non accettata dello stesso evento usa la prenotazione dell'antenato e l'ultima accettata
  insert into preventivi (entity_id, cliente_nome, data_evento, ora_evento, persone, stato,
                          prezzo_a_persona_scavalcato, versione_di)
  values (v_ent, '__VERIFICA__ promemoria', date '1995-12-10', '20:00', 25, 'bozza', 60, v_pA)
  returning id into v_pB;
  v_r := promemoria_caparra(v_pB);
  if not (v_r->>'pronto')::boolean or (v_r->>'versione_id')::uuid <> v_pA or (v_r->>'totale')::numeric <> 1000 then
    raise exception 'VERIFICA (4): la versione non accettata deve usare l''ultima accettata: %', v_r;
  end if;

  -- (5) caparra oltre il totale: non pronto
  perform registra_caparra(v_res, 5000);
  v_r := promemoria_caparra(v_pA);
  if (v_r->>'pronto')::boolean or v_r->>'motivo' <> 'caparra_oltre_il_totale' then
    raise exception 'VERIFICA (5): caparra oltre il totale: %', v_r;
  end if;
  perform registra_caparra(v_res, 300);

  -- (6) caparra tenuta: non pronto
  perform trattieni_caparra(v_res, 'VERIFICA promemoria');
  v_r := promemoria_caparra(v_pA);
  if (v_r->>'pronto')::boolean or v_r->>'motivo' <> 'caparra_tenuta' then
    raise exception 'VERIFICA (6): caparra tenuta: %', v_r;
  end if;
  perform annulla_trattenuta_caparra(v_res);

  -- (7) preventivo non accettato e senza prenotazione: non pronto
  insert into preventivi (entity_id, cliente_nome, data_evento, ora_evento, persone, stato, prezzo_a_persona_scavalcato)
  values (v_ent, '__VERIFICA__ promemoria', date '1995-12-11', '20:00', 10, 'bozza', 40)
  returning id into v_pB;
  v_r := promemoria_caparra(v_pB);
  if (v_r->>'pronto')::boolean or v_r->>'motivo' <> 'non_accettato' then
    raise exception 'VERIFICA (7): preventivo senza prenotazione: %', v_r;
  end if;

  -- (8) NON scrive niente: la cassa e' quella che e' dopo la registrazione, e i fogli non si muovono
  if exists (select 1 from preventivo_fogli where preventivo_id in (select id from preventivi where cliente_nome like '__VERIFICA__%')) then
    raise exception 'VERIFICA (8): il promemoria ha scritto nel registro dei fogli.';
  end if;

  -- (9) lo staff non lo legge
  perform set_config('request.jwt.claims', null, true);
  perform set_config('request.jwt.claims', json_build_object('sub', (select user_id from user_roles where role <> 'titolare' limit 1), 'role', 'authenticated')::text, true);
  begin
    perform promemoria_caparra(v_pA);
    raise exception 'VERIFICA (9): lo staff ha letto il promemoria.';
  exception when others then
    -- Deve fallire PROPRIO per il permesso, non per un altro motivo qualunque.
    if sqlerrm not like '%del titolare%' then
      raise exception 'VERIFICA (9): errore diverso da quello atteso per lo staff: %', sqlerrm;
    end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  -- (10) prezzo a persona zero: «senza prezzo», non «caparra oltre il totale»
  update preventivi set prezzo_a_persona_scavalcato = 0 where id = v_pA;
  v_r := promemoria_caparra(v_pA);
  if (v_r->>'pronto')::boolean or v_r->>'motivo' <> 'senza_prezzo' then
    raise exception 'VERIFICA (10): prezzo zero: %', v_r;
  end if;
  update preventivi set prezzo_a_persona_scavalcato = 50 where id = v_pA;

  -- (11) evento annullato (nessuna versione accettata): non pronto, e NIENTE ripiego sulla versione aperta.
  -- Si simula quello che fa il trigger dell'evento annullato (preventivi → «annullato») senza farlo partire,
  -- cosi' non parte nessun avviso.
  update preventivi set stato = 'annullato' where id = v_pA;
  v_r := promemoria_caparra(v_pA);
  if (v_r->>'pronto')::boolean or v_r->>'motivo' <> 'evento_annullato' then
    raise exception 'VERIFICA (11): evento annullato: %', v_r;
  end if;

  -- Pulizia: si scollega PRIMA e si cancella DOPO, come le altre verifiche.
  -- Gli id si raccolgono PRIMA di cancellare: le lapidi si tolgono per identificativo, non per intervallo.
  select array_agg(id::text) into v_ids from preventivi where cliente_nome like '__VERIFICA__%';
  v_ids := coalesce(v_ids, '{}') || v_res::text || v_mov;
  update preventivi set reservation_id = null where cliente_nome like '__VERIFICA__%';
  delete from preventivi where versione_di is not null and cliente_nome like '__VERIFICA__%';
  delete from preventivi where cliente_nome like '__VERIFICA__%';
  delete from reservation_deposits where reservation_id = v_res;
  delete from cash_movements where reservation_id = v_res;
  delete from reservations where id = v_res;
  delete from deleted_records where record_id = any(v_ids);

  if (select coalesce(balance, 0) from v_cash_balance where entity_id = v_ent) <> v_s0 then
    raise exception 'VERIFICA: il saldo di cassa non e'' tornato a quello di partenza.';
  end if;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del promemoria della caparra');
  raise notice 'verifica: il promemoria della caparra dice i sette casi, senza costi e senza scrivere, saldo tornato a %', euro(v_s0);
end $verifica$;

insert into applied_migrations (version, name)
values ('20261129000001', 'il_promemoria_della_caparra')
on conflict (version) do nothing;
