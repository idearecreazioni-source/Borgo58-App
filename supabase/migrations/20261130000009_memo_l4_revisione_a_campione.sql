-- =====================================================================
-- MEMO LIBERO, PASSO L4: LA REVISIONE A CAMPIONE DELLE RISPOSTE (30/11/2026)
-- =====================================================================
-- Piano: PIANO_MEMO_libero_21-11.md. La chat ora risponde anche con la «lettura libera» (strumento `interroga`): un conto che
-- il modello compila da solo, non una lettura fissa confrontata ogni notte con la pagina. Serve un paracadute a parte.
--
-- Come il confronto notturno (20261115000017) e sullo stesso impianto: ogni LUNEDI' alle 03:45 di Roma, SU WORK, il database
-- RIFA le letture libere dell'ultima settimana e le confronta con i numeri che la chat aveva visto. La prima settimana si
-- rifanno TUTTE, poi a campione (5 a settimana). Se in un periodo GIA' CHIUSO i numeri sono diversi, arriva un avviso su
-- Telegram: o i dati sono cambiati a ritroso, o la risposta era sbagliata. Se tutto torna, silenzio.
--
-- ⚠️ Cosa viene confrontato: la chat salva nel registro (`memo_messaggi.strumenti`) la scheda ESATTA e l'elenco dei numeri
--    arrivati al modello (`numeri`, in ordine crescente, solo se sono al massimo 60). Qui la scheda si rilancia con la stessa
--    porta (`memo_interroga`) e i numeri si confrontano. Esiti:
--      · uguale          — gli stessi numeri;
--      · cambiata        — numeri diversi, ma il periodo non e' chiuso (o e' un'anagrafica): puo' essere normale, non avvisa;
--      · diversa         — numeri diversi in un periodo CHIUSO prima del giorno della risposta: AVVISA;
--      · non_rifatta     — la scheda oggi non gira (errore): si scrive il perche', non avvisa;
--      · non_confrontabile — la risposta e' di prima della L4 o ha troppi numeri: non si puo' confrontare.
--    Il confronto con la PAGINA resta alla revisione del lunedi' (revisore), che legge `memo_revisioni`.
-- ⚠️ LE DUE FUNZIONI NON SONO «security definer» (a differenza del confronto notturno): dentro una funzione che gira coi
--    permessi del proprietario il passaggio al ruolo di sola lettura e' vietato («cannot set parameter role within
--    security-definer function», provato su Prova il 30/11), e la porta `memo_interroga` ci passa di proposito. Le fa partire
--    pg_cron, che gira come proprietario del database; nessun altro ruolo puo' eseguirle (revoke).
-- ⚠️ La porta lascia il ruolo di sola lettura fino a fine transazione: ogni rilancio avviene dentro un blocco che si annulla
--    apposta, cosi' il ruolo torna com'era e se ne possono rifare molti di fila.
-- ⚠️ Un controllo che tace perche' e' rotto e' il caso peggiore: il lavoro lascia il battito (`stato_lavori`), la sentinella
--    lo sorveglia (se non gira per piu' di 8 giorni lo dice), e un errore a meta' ha il suo avviso. (I numeri dell'avviso sono quelli della lettura rifatta, mai nomi.)
--
-- Solo lettura dei dati di MEMO, niente intelligenza artificiale (costo zero), nessun dato personale nell'avviso.
-- =====================================================================

create table if not exists memo_revisioni (
  id               uuid primary key default gen_random_uuid(),
  eseguita_il      timestamptz not null,
  messaggio_id     uuid not null references memo_messaggi(id) on delete cascade,
  rif              text,
  scheda           jsonb,
  esito            text not null,
  dettaglio        text,
  creata_il        timestamptz not null default now(),
  constraint memo_revisione_esito_noto check (esito in ('uguale', 'cambiata', 'diversa', 'non_rifatta', 'non_confrontabile'))
);
comment on table memo_revisioni is
  'La revisione a campione delle risposte di MEMO che usano la lettura libera: ogni lunedi'' la scheda salvata si rifa e si confrontano i numeri. Scritta solo da memo_rivedi_letture_libere(). Leggibile dal titolare.';
comment on column memo_revisioni.esito is 'uguale, cambiata (periodo non chiuso), diversa (periodo chiuso: avviso), non_rifatta, non_confrontabile.';
comment on constraint memo_revisione_esito_noto on memo_revisioni is
  'L''esito di una revisione e'' uno solo tra: uguale, cambiata, diversa, non_rifatta, non_confrontabile.';
create index if not exists idx_memo_revisioni_data on memo_revisioni (eseguita_il desc);
create index if not exists idx_memo_revisioni_messaggio on memo_revisioni (messaggio_id);

alter table memo_revisioni enable row level security;
drop policy if exists memo_revisioni_leggi on memo_revisioni;
create policy memo_revisioni_leggi on memo_revisioni
  for select to authenticated using ((select is_titolare()));
-- solo lettura per il titolare: nessuna scrittura da fuori, nemmeno bloccata dalla sola RLS
revoke all on memo_revisioni from anon, authenticated;
grant select on memo_revisioni to authenticated;

-- ---------------------------------------------------------------------
-- I numeri di una risposta della porta: tutte le celle numeriche, arrotondate al centesimo, in ordine crescente
-- ---------------------------------------------------------------------
create or replace function memo_numeri_di(p_righe jsonb)
returns numeric[]
language sql
immutable
set search_path = pg_catalog, pg_temp
as $fn$
  select coalesce(array_agg(round((c.value #>> '{}')::numeric, 2) order by round((c.value #>> '{}')::numeric, 2)), '{}'::numeric[])
    from jsonb_array_elements(case when jsonb_typeof(p_righe) = 'array' then p_righe else '[]'::jsonb end) r(riga),
         lateral jsonb_each(case when jsonb_typeof(r.riga) = 'object' then r.riga else '{}'::jsonb end) c
   where jsonb_typeof(c.value) = 'number';
$fn$;
revoke all on function memo_numeri_di(jsonb) from public, anon, authenticated;
comment on function memo_numeri_di(jsonb) is
  'Le celle numeriche delle righe lette dalla porta di MEMO, al centesimo, in ordine crescente (per confrontare una lettura con la sua rilettura).';

-- ---------------------------------------------------------------------
-- La revisione: rifa le letture libere dal registro e le confronta
-- ---------------------------------------------------------------------
create or replace function memo_rivedi_letture_libere(
  p_dal timestamptz, p_tutte boolean default false, p_quanti integer default 5, p_conversazione uuid default null)
returns table (messaggio_id uuid, rif text, esito text, dettaglio text)
language plpgsql
set search_path = public
as $fn$
declare
  v_ora      timestamptz := clock_timestamp();
  v_titolare uuid;
  r          record;
  v_ris      jsonb;
  v_err      text;
  v_nuovi    numeric[];
  v_salvati  numeric[];
  v_chiuso   boolean;
  v_esito    text;
  v_det      text;
begin
  -- Si rilegge COME LEGGE MEMO: con la sessione del titolare (il lavoro pianificato non ne ha una).
  select ur.user_id into v_titolare from user_roles ur where ur.role = 'titolare' limit 1;
  if v_titolare is null then
    raise exception 'Non c''e'' un titolare: non posso rileggere come legge MEMO.';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);

  for r in
    select m.id as mid, m.creato_il, (e.value ->> 'rif') as rif, e.value -> 'scheda' as scheda, e.value -> 'numeri' as numeri, e.value -> 'troncato' as tronc
      from memo_messaggi m
      cross join lateral jsonb_array_elements(case when jsonb_typeof(m.strumenti) = 'array' then m.strumenti else '[]'::jsonb end) e(value)
     where m.ruolo = 'memo'
       and m.creato_il >= p_dal
       and (p_conversazione is null or m.conversazione_id = p_conversazione)
       and jsonb_typeof(e.value) = 'object'
       and e.value ->> 'nome' = 'interroga'
       and not (e.value ? 'errore')
       and jsonb_typeof(e.value -> 'scheda') = 'object'
     order by random()
     limit (case when p_tutte then null else greatest(coalesce(p_quanti, 5), 1) end)
  loop
    -- tempo massimo del giro: il resto si recupera il lunedi' dopo (la prima settimana «tutte» resta accesa finche' serve)
    if clock_timestamp() - v_ora > interval '4 minutes' then exit; end if;
    v_ris := null; v_err := null; v_esito := null; v_det := null; v_nuovi := null; v_salvati := null;

    -- il rilancio dentro un blocco che si annulla: la porta passa al ruolo di sola lettura fino a fine transazione
    begin
      v_ris := public.memo_interroga(r.scheda);
      raise exception using errcode = 'P0001', message = 'ZZ_RIFATTA';
    exception when others then
      if sqlerrm <> 'ZZ_RIFATTA' then v_err := sqlerrm; end if;
    end;

    if v_err is not null then
      v_esito := 'non_rifatta';
      v_det := left(v_err, 300);
    elsif r.tronc = 'true'::jsonb then
      v_esito := 'non_confrontabile';
      v_det := 'La risposta era troncata (piu'' di 200 righe): le prime righe possono cambiare ordine tra una lettura e l''altra.';
    elsif r.numeri is null or jsonb_typeof(r.numeri) <> 'array' then
      v_esito := 'non_confrontabile';
      v_det := 'La risposta non porta l''elenco dei numeri visti dalla chat (e'' di prima della revisione, o ne ha troppi).';
    else
      v_nuovi := memo_numeri_di(v_ris -> 'righe');
      select coalesce(array_agg(round(x.value::numeric, 2) order by round(x.value::numeric, 2)), '{}'::numeric[])
        into v_salvati from jsonb_array_elements_text(r.numeri) x(value);
      -- confronto con tolleranza: la chat arrotonda in JavaScript, il database con round(): a meta' centesimo possono differire di 0,01
      if coalesce(array_length(v_nuovi, 1), 0) = coalesce(array_length(v_salvati, 1), 0)
         and not exists (select 1 from unnest(v_nuovi, v_salvati) as t(a, b) where abs(a - b) > 0.011) then
        v_esito := 'uguale';
      else
        -- «chiuso» = il periodo finisce PRIMA del giorno in cui la chat ha risposto: i numeri non dovrebbero piu' cambiare
        begin
          v_chiuso := (r.scheda ? 'al') and (r.scheda ->> 'al')::date < (r.creato_il at time zone 'Europe/Rome')::date;
        exception when others then
          v_chiuso := false;
        end;
        v_esito := case when v_chiuso then 'diversa' else 'cambiata' end;
        v_det := 'La chat aveva visto ' || coalesce(array_to_string(v_salvati[1:12], ', '), '-')
              || ' e oggi la stessa scheda da'' ' || coalesce(array_to_string(v_nuovi[1:12], ', '), '-')
              || case when v_chiuso then ' (periodo chiuso)' else ' (periodo non chiuso)' end;
      end if;
    end if;

    insert into memo_revisioni (eseguita_il, messaggio_id, rif, scheda, esito, dettaglio)
    values (v_ora, r.mid, r.rif, r.scheda, v_esito, v_det);

    messaggio_id := r.mid; rif := r.rif; esito := v_esito; dettaglio := v_det;
    return next;
  end loop;
end;
$fn$;
revoke all on function memo_rivedi_letture_libere(timestamptz, boolean, integer, uuid) from public, anon, authenticated;
comment on function memo_rivedi_letture_libere(timestamptz, boolean, integer, uuid) is
  'Rifa le letture libere di MEMO dal registro (a campione, o tutte) e confronta i numeri con quelli visti dalla chat. Scrive memo_revisioni. Non avvisa: lo fa lancia_revisione_memo().';

-- ---------------------------------------------------------------------
-- Il lavoro del lunedi': avvisa su Telegram solo se una risposta e' diversa; lascia il battito
-- ---------------------------------------------------------------------
create or replace function lancia_revisione_memo(p_forza boolean default false)
returns jsonb
language plpgsql
set search_path = public
as $fn$
declare
  v_roma   timestamp := (now() at time zone 'Europe/Rome');
  v_oggi   text := to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD');
  v_tutte  boolean;
  v_tot    integer := 0;
  v_dive   integer := 0;
  v_frasi  text := '';
  r        record;
begin
  -- pg_cron ragiona in UTC: il lavoro e' programmato alle 1:45 E alle 2:45 UTC del lunedi' e passa solo quella che cade alle 3 qui.
  if (extract(isodow from v_roma) <> 1 or extract(hour from v_roma) <> 3) and not p_forza then
    return jsonb_build_object('saltato', true, 'ora_locale', extract(hour from v_roma)::integer);
  end if;

  -- la prima settimana si rifanno TUTTE le letture libere, poi 5 a settimana
  v_tutte := not exists (select 1 from memo_revisioni where eseguita_il <= now() - interval '6 days');

  begin
    for r in select * from memo_rivedi_letture_libere(now() - interval '7 days', v_tutte, 5) loop
      v_tot := v_tot + 1;
      if r.esito = 'diversa' then
        v_dive := v_dive + 1;
        if v_dive <= 3 then
          v_frasi := v_frasi || case when v_frasi = '' then '' else '; ' end || '[' || coalesce(r.rif, '?') || '] ' || coalesce(r.dettaglio, '');
        end if;
      end if;
    end loop;

    if v_dive > 0 then
      perform segnala_allarme(
        'memo_revisione_' || v_oggi,
        'La revisione a campione di MEMO ha trovato ' || v_dive || ' risposte con numeri diversi da quelli riletti. ' || v_frasi
          || case when v_dive > 3 then ' (e altre ' || (v_dive - 3) || ')' else '' end
          || '. Non fidarti di quelle risposte finche'' non le controlliamo.',
        jsonb_build_object('giorno', v_oggi, 'risposte_diverse', v_dive, 'risposte_riviste', v_tot));
    end if;
  exception when others then
    -- Un controllo che tace perche' e' rotto e' il caso peggiore: lo si dice, e NON si lascia il battito.
    perform segnala_allarme(
      'memo_revisione_errore',
      'La revisione a campione delle risposte di MEMO non e'' riuscita: ' || sqlerrm);
    return jsonb_build_object('errore', sqlerrm);
  end;

  insert into stato_lavori (nome, ultimo_successo) values ('memo_revisione', now())
  on conflict (nome) do update set ultimo_successo = excluded.ultimo_successo;
  return jsonb_build_object('riviste', v_tot, 'diverse', v_dive, 'tutte', v_tutte);
end;
$fn$;
revoke all on function lancia_revisione_memo(boolean) from public, anon, authenticated;
comment on function lancia_revisione_memo(boolean) is
  'Il lavoro del lunedi'' alle 03:45 di Roma: rifa le letture libere di MEMO (tutte la prima settimana, poi 5), avvisa su Telegram solo se i numeri sono diversi in un periodo chiuso, lascia il battito. p_forza salta il controllo del giorno e dell''ora (solo per le prove).';

-- ---------------------------------------------------------------------
-- La sentinella lo sorveglia e pg_cron lo fa partire
-- ---------------------------------------------------------------------
insert into lavori_sorvegliati (nome_lavoro, nome_cron, tolleranza_minuti, cosa_smette)
values ('memo_revisione', 'memo-revisione-settimanale', 11520,
        'La revisione a campione delle risposte di MEMO non gira piu'': un numero sbagliato della lettura libera non verrebbe piu'' segnalato.')
on conflict (nome_lavoro) do nothing;

insert into stato_lavori (nome, ultimo_successo) values ('memo_revisione', now())
on conflict (nome) do nothing;

select cron.schedule('memo-revisione-settimanale', '45 1,2 * * 1', $$set local statement_timeout = '10min'; select lancia_revisione_memo();$$);

-- ---------------------------------------------------------------------
-- Verifica: una risposta SBAGLIATA inserita apposta viene vista; quella giusta no. Non manda niente su Telegram. Zero residui.
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_conv uuid;
  v_msg  uuid;
  v_n    integer;
  v_ids  text[];
begin
  if not exists (select 1 from cron.job where jobname = 'memo-revisione-settimanale' and active) then
    raise exception 'VERIFICA: il lavoro del lunedi'' non e'' pianificato.';
  end if;
  if exists (select 1 from lavori_senza_sentinella()) then
    raise exception 'VERIFICA: un lavoro pianificato non e'' sorvegliato dalla sentinella.';
  end if;
  if not exists (select 1 from user_roles where role = 'titolare') then
    raise notice 'Verifica: nessun titolare in questo database, le prove del rilancio sono state saltate.';
    return;
  end if;
  if memo_numeri_di('[{"a": 1.005, "b": "x", "c": 3}, {"a": 2}]'::jsonb) is distinct from array[1.01, 2.00, 3.00]::numeric[] then
    raise exception 'VERIFICA (0): i numeri di una risposta non sono quelli attesi.';
  end if;

  insert into memo_conversazioni (titolo) values ('ZZ verifica revisione') returning id into v_conv;
  -- una risposta con sei letture libere nel registro, ognuna col suo caso:
  --   A giusta (periodo chiuso, 0 conti nel 1995) · B SBAGLIATA APPOSTA (la chat aveva visto 5, oggi sono 0, periodo chiuso)
  --   C numeri diversi ma periodo non chiuso (anagrafica) · D senza numeri (di prima) · E scheda che oggi non gira · F con errore (si salta)
  insert into memo_messaggi (conversazione_id, ruolo, testo, stato, strumenti)
  values (v_conv, 'memo', 'ZZ risposta di prova', 'fatto', jsonb_build_array(
    jsonb_build_object('nome', 'interroga', 'rif', 'Q1', 'numeri', jsonb_build_array(0),
      'scheda', jsonb_build_object('vista', 'conti_sala', 'dal', '1995-01-01', 'al', '1995-01-31', 'misure', jsonb_build_array(jsonb_build_object('fn', 'conta')))),
    jsonb_build_object('nome', 'interroga', 'rif', 'Q2', 'numeri', jsonb_build_array(5),
      'scheda', jsonb_build_object('vista', 'conti_sala', 'dal', '1995-01-01', 'al', '1995-01-31', 'misure', jsonb_build_array(jsonb_build_object('fn', 'conta')))),
    jsonb_build_object('nome', 'interroga', 'rif', 'Q3', 'numeri', jsonb_build_array(123456),
      'scheda', jsonb_build_object('vista', 'personale', 'misure', jsonb_build_array(jsonb_build_object('fn', 'conta')))),
    jsonb_build_object('nome', 'interroga', 'rif', 'Q4',
      'scheda', jsonb_build_object('vista', 'personale', 'misure', jsonb_build_array(jsonb_build_object('fn', 'conta')))),
    jsonb_build_object('nome', 'interroga', 'rif', 'Q5', 'numeri', jsonb_build_array(1),
      'scheda', jsonb_build_object('vista', 'vista_che_non_esiste')),
    jsonb_build_object('nome', 'interroga', 'rif', 'Q6', 'errore', 'scheda rifiutata', 'scheda', jsonb_build_object('vista', 'personale'))
  )) returning id into v_msg;

  -- tutte: le sei voci, tranne quella con l'errore
  select count(*)::integer into v_n from memo_rivedi_letture_libere(now() - interval '1 day', true, 5, v_conv);
  if v_n <> 5 then raise exception 'VERIFICA (1): dovevano essere riviste 5 letture, sono %.', v_n; end if;
  if (select esito from memo_revisioni where messaggio_id = v_msg and rif = 'Q1') is distinct from 'uguale' then
    raise exception 'VERIFICA (2): la risposta giusta non risulta uguale.'; end if;
  if (select esito from memo_revisioni where messaggio_id = v_msg and rif = 'Q2') is distinct from 'diversa' then
    raise exception 'VERIFICA (3): la risposta SBAGLIATA inserita apposta non e'' stata vista (esito %).',
      (select esito from memo_revisioni where messaggio_id = v_msg and rif = 'Q2'); end if;
  if (select esito from memo_revisioni where messaggio_id = v_msg and rif = 'Q3') is distinct from 'cambiata' then
    raise exception 'VERIFICA (4): un periodo non chiuso non doveva essere "diversa".'; end if;
  if (select esito from memo_revisioni where messaggio_id = v_msg and rif = 'Q4') is distinct from 'non_confrontabile' then
    raise exception 'VERIFICA (5): senza numeri salvati doveva essere non confrontabile.'; end if;
  if (select esito from memo_revisioni where messaggio_id = v_msg and rif = 'Q5') is distinct from 'non_rifatta' then
    raise exception 'VERIFICA (6): una scheda che non gira doveva essere non rifatta.'; end if;
  if exists (select 1 from memo_revisioni where messaggio_id = v_msg and rif = 'Q6') then
    raise exception 'VERIFICA (7): una scheda con l''errore non si rifa.'; end if;

  -- a campione: due sole
  select count(*)::integer into v_n from memo_rivedi_letture_libere(now() - interval '1 day', false, 2, v_conv);
  if v_n <> 2 then raise exception 'VERIFICA (8): a campione dovevano essere 2 letture, sono %.', v_n; end if;
  -- fuori dalla finestra di tempo: nessuna
  select count(*)::integer into v_n from memo_rivedi_letture_libere(now() + interval '1 day', true, 5, v_conv);
  if v_n <> 0 then raise exception 'VERIFICA (9): una risposta di oggi non doveva essere vista con una finestra nel futuro.'; end if;
  -- il lavoro non si lancia da fuori
  if has_function_privilege('authenticated', 'lancia_revisione_memo(boolean)', 'execute')
     or has_function_privilege('anon', 'memo_rivedi_letture_libere(timestamptz, boolean, integer, uuid)', 'execute') then
    raise exception 'VERIFICA (10): le funzioni della revisione sono aperte a chi non deve.'; end if;

  perform set_config('request.jwt.claims', null, true);
  -- pulizia: le revisioni vanno via con il messaggio (cascata); la conversazione porta con se' i messaggi
  v_ids := array[v_conv::text, v_msg::text];
  delete from memo_conversazioni where id = v_conv;
  delete from deleted_records where record_id = any(v_ids);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della revisione a campione di MEMO');
  raise notice 'verifica: la revisione a campione vede la risposta sbagliata inserita apposta, lascia stare quella giusta, e non manda niente su Telegram';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000009', 'memo_l4_revisione_a_campione') on conflict (version) do nothing;
