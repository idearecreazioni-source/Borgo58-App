-- =====================================================================
-- 20261210000001 — GLI AVVISI E LA POSTA NON TACCIONO
-- =====================================================================
-- Revisione di work del 9/12/2026, punti 1 e 2. La causa e' la stessa:
-- `net.http_post` accoda e basta, non aspetta la risposta.
--
-- 1. Un allarme veniva segnato «avvisato» appena accodato: se Telegram o la
--    funzione non rispondevano, era perso. Ora si ricorda il numero della
--    richiesta, e il giro di sorveglianza (ogni 15 minuti) guarda com'e'
--    finita: consegnato, da rimandare, o abbandonato dopo 12 tentativi (3 ore).
-- 2. La lettura della posta scriveva il battito senza sapere se `posta-leggi`
--    avesse letto. Ora il battito con posta in coda lo scrive la funzione
--    online quando ha finito, e una mail ferma da piu' di un'ora fa avviso.
--
-- Idempotente, con verifica finale.
-- rete-guardie: segnala_allarme — l'invio si sposta in spedisci_allarme
-- rete-guardie: chiedi_lettura_posta — il battito passa da segna_lettura_posta_finita
-- =====================================================================

alter table allarmi
  add column if not exists categoria    text,
  add column if not exists richiesta_id bigint,
  add column if not exists inviato_il   timestamptz,
  add column if not exists tentativi    integer not null default 0;

comment on column allarmi.notificato is
  'Vero solo quando la funzione di avviso ha RISPOSTO bene. Accodare la richiesta non basta.';

-- La decisione separata dall'invio, perche' si possa provare senza mandare
-- messaggi veri (stessa idea di `allarme_frenato`).
create or replace function esito_avviso(
  p_risposta   boolean,
  p_codice     integer,
  p_inviato_il timestamptz,
  p_tentativi  integer
)
returns text
language sql
stable
set search_path = public
as $funzione$
  select case
    when p_risposta and p_codice between 200 and 299 then 'consegnato'
    -- Nessuna risposta ancora: si aspetta un quarto d'ora.
    when not p_risposta and p_inviato_il > now() - interval '14 minutes' then 'aspetta'
    when p_tentativi >= 12 then 'abbandona'
    else 'riprova'
  end
$funzione$;

revoke all on function esito_avviso(boolean, integer, timestamptz, integer) from public, anon, authenticated;

create or replace function spedisci_allarme(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  a       allarmi%rowtype;
  v_firma text;
  v_anon  text;
  v_base  text;
  v_richiesta bigint;
begin
  select * into a from allarmi where id = p_id;
  if not found then
    return;
  end if;

  select decrypted_secret into v_firma from vault.decrypted_secrets where name = 'notifiche_firma';
  select decrypted_secret into v_anon  from vault.decrypted_secrets where name = 'chiave_anon';
  -- NESSUN RIPIEGO: l'indirizzo e' quello di QUESTO database, o niente.
  select url_funzioni_configurato() into v_base;

  if v_firma is null or v_anon is null or v_base is null then
    raise warning 'Allarme registrato ma non inviato: nel Vault di questo database manca la parola d''ordine, la chiave pubblica o l''indirizzo delle funzioni (url_funzioni). Non chiamo un altro progetto al posto suo.';
    return;
  end if;

  select net.http_post(
    url := v_base || '/notify-telegram-reservation',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_anon,
      'x-borgo58-firma', v_firma
    ),
    -- Il tempo predefinito e' breve: una risposta lenta farebbe un doppione.
    timeout_milliseconds := 15000,
    body := jsonb_build_object(
      'type', 'allarme',
      'allarme', jsonb_build_object(
        'tipo', a.tipo,
        'messaggio', a.messaggio,
        'categoria', coalesce(nullif(a.categoria, ''), 'guasto'),
        'quando', a.creato_il)
    )
  ) into v_richiesta;

  update allarmi
     set richiesta_id = v_richiesta,
         inviato_il = now(),
         tentativi = tentativi + 1
   where id = p_id;
end
$funzione$;

revoke all on function spedisci_allarme(uuid) from public, anon, authenticated;

create or replace function segnala_allarme(p_tipo text, p_messaggio text, p_dettagli jsonb default null::jsonb, p_categoria text default 'guasto'::text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_id uuid;
begin
  -- Freno anti-tempesta: un guasto a raffica produce UN avviso all'ora.
  -- La regola sta in `allarme_frenato()` perche' si possa verificare
  -- senza spedire niente.
  if allarme_frenato(p_tipo) then
    return false;
  end if;

  insert into allarmi (tipo, messaggio, dettagli, categoria)
  values (p_tipo, p_messaggio, p_dettagli, p_categoria)
  returning id into v_id;

  perform spedisci_allarme(v_id);
  return true;
end
$funzione$;

create or replace function ricontrolla_allarmi()
returns integer
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  a          record;
  v_codice   integer;
  v_risposta boolean;
  v_esito    text;
  v_rimandati integer := 0;
begin
  for a in
    select id, richiesta_id, inviato_il, tentativi
      from allarmi
     where not notificato
       and richiesta_id is not null
       -- pg_net tiene le risposte poche ore: oltre, non si sa piu' niente.
       and creato_il > now() - interval '6 hours'
     order by creato_il
     limit 20
  loop
    select r.status_code into v_codice from net._http_response r where r.id = a.richiesta_id;
    v_risposta := found;
    v_esito := esito_avviso(v_risposta, v_codice, a.inviato_il, a.tentativi);

    if v_esito = 'consegnato' then
      update allarmi set notificato = true where id = a.id;
    elsif v_esito = 'riprova' then
      perform spedisci_allarme(a.id);
      v_rimandati := v_rimandati + 1;
    elsif v_esito = 'abbandona' then
      -- Esce dalla coda: resta non avvisato, e non occupa il posto degli altri.
      update allarmi set richiesta_id = null where id = a.id;
      raise warning 'Avviso % abbandonato dopo % tentativi', a.id, a.tentativi;
    end if;
  end loop;
  return v_rimandati;
end
$funzione$;

revoke all on function ricontrolla_allarmi() from public, anon, authenticated;

-- La sorveglianza: il corpo vivo, con in piu' il ricontrollo degli avvisi.
create or replace function controlla_lavori_pianificati()
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  r record;
begin
  for r in select * from lavori_in_silenzio() loop
    -- Un tipo di allarme per lavoro: il freno anti-tempesta è per tipo,
    -- e con un tipo solo il secondo lavoro rotto resterebbe muto per un'ora.
    perform segnala_allarme(
      'lavoro_fermo_' || r.nome_lavoro,
      'Il lavoro «' || r.nome_cron || '» non arriva in fondo da ' ||
        greatest(r.minuti, 0) || ' minuti. ' || r.cosa_smette,
      jsonb_build_object('lavoro', r.nome_lavoro, 'minuti', r.minuti)
    );
  end loop;

  for r in select * from lavori_senza_sentinella() loop
    if r.verso = 'non_sorvegliato' then
      perform segnala_allarme(
        'lavoro_non_sorvegliato',
        'Il lavoro pianificato «' || r.nome_cron || '» non è sorvegliato da nessuno: ' ||
        'se smettesse di girare, non se ne accorgerebbe nessuno.',
        jsonb_build_object('lavoro', r.nome_cron)
      );
    else
      perform segnala_allarme(
        'lavoro_sparito',
        'Il lavoro «' || r.nome_cron || '» risulta sorvegliato ma non è più pianificato, o è stato disattivato.',
        jsonb_build_object('lavoro', r.nome_cron)
      );
    end if;
  end loop;

  perform ricontrolla_allarmi();

  -- IL BATTITO PROPRIO si scrive IN FONDO: dice «sono arrivata in fondo».
  insert into stato_lavori (nome, ultimo_successo)
  values ('sentinella', now())
  on conflict (nome) do update set ultimo_successo = excluded.ultimo_successo;
end
$fn$;

-- La posta: la funzione online dice quando ha finito davvero.
create or replace function segna_lettura_posta_finita()
returns void
language sql
security definer
set search_path = public
as $funzione$
  insert into stato_lavori (nome, ultimo_successo)
  values ('lettura_posta', now())
  on conflict (nome) do update set ultimo_successo = excluded.ultimo_successo;
$funzione$;

revoke all on function segna_lettura_posta_finita() from public, anon, authenticated;
grant execute on function segna_lettura_posta_finita() to service_role;

-- Da quando la mail aspetta: un «Riprova» su una mail di ieri non deve
-- far dire subito «ferma».
alter table posta_ricevuta add column if not exists in_coda_dal timestamptz;

create or replace function segna_posta_rimessa_in_coda()
returns trigger
language plpgsql
set search_path = public
as $funzione$
begin
  if new.stato = 'da_leggere'
     and (old.stato is distinct from 'da_leggere' or new.tentativi_lettura < old.tentativi_lettura) then
    new.in_coda_dal := now();
  end if;
  return new;
end
$funzione$;

revoke all on function segna_posta_rimessa_in_coda() from public, anon, authenticated;

drop trigger if exists posta_rimessa_in_coda on posta_ricevuta;
create trigger posta_rimessa_in_coda
  before update on posta_ricevuta
  for each row execute function segna_posta_rimessa_in_coda();

-- Una mail rotta puo' tenere fermo il battito per tre giri: 45 minuti erano
-- troppo pochi.
update lavori_sorvegliati set tolleranza_minuti = 90
 where nome_lavoro = 'lettura_posta' and tolleranza_minuti < 90;

-- Una mail «da leggere» da piu' di un'ora vuol dire che la lettura non va.
-- Quelle su cui MEMO si e' arreso hanno gia' il loro avviso
-- (`avvisa_posta_illeggibile`). Una volta al giorno, non una all'ora.
create or replace function avvisa_posta_ferma()
returns boolean
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_tipo text := 'posta_ferma_' || (now() at time zone 'Europe/Rome')::date::text;
  v_n    integer;
begin
  if exists (select 1 from allarmi where tipo = v_tipo) then
    return false;
  end if;

  select count(*) into v_n
    from posta_ricevuta p
   where p.stato = 'da_leggere'
     and coalesce(p.in_coda_dal, p.ricevuta_il) < now() - interval '1 hour'
     and p.tentativi_lettura < (select coalesce(max_tentativi_lettura_posta, 3)
                                  from service_settings limit 1);
  if coalesce(v_n, 0) = 0 then
    return false;
  end if;

  perform segnala_allarme(
    v_tipo,
    'Ci sono ' || v_n || ' mail ancora da leggere da più di un''ora: MEMO non le sta leggendo. ' ||
    'Le trovi in Archivio Documenti → Posta in arrivo.',
    jsonb_build_object('quante', v_n),
    'posta');
  return true;
end
$funzione$;

revoke all on function avvisa_posta_ferma() from public, anon, authenticated;

create or replace function chiedi_lettura_posta()
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_firma text;
  v_anon  text;
  v_base  text;
  n       integer;
begin
  -- IL PORTIERE E' `auth.uid() is not null`, NON `is_titolare()`.
  -- Questa funzione ha DUE chiamanti con due identita' diverse: il lavoro
  -- pianificato, che gira come proprietario del database e per cui
  -- `is_titolare()` e' FALSO, e il titolare che preme «Leggila adesso».
  if auth.uid() is not null and not is_titolare() then
    raise exception 'Solo il titolare puo'' chiedere a MEMO di leggere la posta adesso';
  end if;

  -- L'avviso delle mail illeggibili si guarda a OGNI giro, anche quando
  -- non c'e' niente da leggere: le mail su cui MEMO si e' arreso restano
  -- ferme proprio quando la coda e' vuota.
  perform avvisa_posta_illeggibile();
  perform avvisa_posta_ferma();

  select count(*) into n from posta_ricevuta where stato = 'da_leggere';
  if n = 0 then
    -- Niente da leggere: nessuna chiamata, nessun costo — ma il giro c'è
    -- stato, e va scritto.
    perform segna_lettura_posta_finita();
    return false;
  end if;

  select decrypted_secret into v_firma from vault.decrypted_secrets where name = 'notifiche_firma';
  select decrypted_secret into v_anon  from vault.decrypted_secrets where name = 'chiave_anon';
  -- NESSUN RIPIEGO: l'indirizzo e' quello di QUESTO database, o niente.
  select url_funzioni_configurato() into v_base;

  if v_firma is null or v_anon is null or v_base is null then
    raise warning 'Posta non letta: nel Vault di questo database manca la parola d''ordine, la chiave pubblica o l''indirizzo delle funzioni (url_funzioni). Non chiamo un altro progetto al posto suo.';
    return false;
  end if;

  perform net.http_post(
    url := v_base || '/posta-leggi',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_anon,
      'x-borgo58-firma', v_firma
    ),
    body := '{}'::jsonb
  );

  -- Qui il battito NON si scrive: la richiesta e' solo accodata. Lo scrive
  -- `posta-leggi` quando ha finito.
  return true;
end
$function$;

-- ---------------------------------------------------------------------
-- Verifica: la decisione per intero, senza spedire niente.
-- ---------------------------------------------------------------------
do $verifica$
begin
  if esito_avviso(true, 200, now(), 1) <> 'consegnato'
     or esito_avviso(true, 502, now(), 1) <> 'riprova'
     or esito_avviso(true, null, now(), 1) <> 'riprova'
     or esito_avviso(false, null, now(), 1) <> 'aspetta'
     or esito_avviso(false, null, now() - interval '20 minutes', 1) <> 'riprova'
     or esito_avviso(true, 502, now(), 12) <> 'abbandona'
  then
    raise exception 'VERIFICA: la decisione sugli avvisi non torna';
  end if;

  if has_function_privilege('authenticated', 'public.spedisci_allarme(uuid)'::regprocedure, 'execute')
     or has_function_privilege('authenticated', 'public.ricontrolla_allarmi()'::regprocedure, 'execute')
     or has_function_privilege('authenticated', 'public.segna_lettura_posta_finita()'::regprocedure, 'execute')
     or not has_function_privilege('service_role', 'public.segna_lettura_posta_finita()'::regprocedure, 'execute')
  then
    raise exception 'VERIFICA: i permessi delle funzioni nuove non sono quelli attesi';
  end if;
end
$verifica$;

insert into applied_migrations (version, name)
values ('20261210000001', 'gli_avvisi_e_la_posta_non_tacciono') on conflict (version) do nothing;
