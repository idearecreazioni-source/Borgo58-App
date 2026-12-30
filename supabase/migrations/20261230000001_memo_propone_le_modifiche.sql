-- =====================================================================
-- MEMO PROPONE LE MODIFICHE — 30/12/2026
-- =====================================================================
-- MEMO nella chat legge gia' libero. Da qui puo' anche PREPARARE una modifica: la proposta resta scritta qui,
-- Alessio dice Si' o No, e solo col Si' il server la esegue col suo accesso (RLS e permessi di sempre).
--
-- Due cose:
--   1. `memo_proposte`: cosa MEMO voleva fare, cosa e' stato mostrato, com'e' finita. E' anche la traccia che il
--      controllo delle 15 e delle 23 rilegge. Nessuno la cancella dall'app.
--   2. `memo_catalogo_scritture()`: l'elenco di cio' che MEMO puo' toccare. Fuori: chiavi e accessi, registri di
--      sistema, fiscale, tutto cio' che fa uscire qualcosa, e cio' che e' riservato all'AI.
--
-- Idempotente, con verifica finale.
-- =====================================================================

create table if not exists memo_proposte (
  id               uuid primary key default gen_random_uuid(),
  conversazione_id uuid not null references memo_conversazioni(id) on delete cascade,
  tipo             text not null constraint memo_proposta_tipo check (tipo in ('operazione','inserisci','modifica','cancella')),
  nome             text not null,
  valori           jsonb not null default '{}'::jsonb,
  righe            uuid[] not null default '{}',
  foto             jsonb,
  scheda           jsonb not null,
  stato            text not null default 'attesa'
                   constraint memo_proposta_stato check (stato in ('attesa','in_corso','eseguita','rifiutata','non_riuscita','scaduta')),
  esito            text,
  creata_da        uuid not null default auth.uid(),
  creata_il        timestamptz not null default now(),
  decisa_il        timestamptz
);

comment on table memo_proposte is
  'Le modifiche che MEMO ha preparato nella chat: la scheda mostrata, il si'' o no di Alessio e come e'' finita.';

create index if not exists idx_memo_proposte_conversazione on memo_proposte (conversazione_id, creata_il);

alter table memo_proposte enable row level security;
drop policy if exists memo_proposte_titolare on memo_proposte;
create policy memo_proposte_titolare on memo_proposte
  for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));
revoke all on memo_proposte from anon, authenticated;
grant select, insert on memo_proposte to authenticated;
grant update (stato, esito, decisa_il) on memo_proposte to authenticated;

-- ---------------------------------------------------------------------
-- COSA MEMO PUO' TOCCARE
-- ---------------------------------------------------------------------
create or replace function memo_catalogo_scritture()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  -- Tavole che non si leggono ne' si scrivono da qui.
  v_tavole_no constant text := '^(memo_|document|posta|pec_|mail|chiavi|profiles|ruoli|utenti|permess|deleted_records|applied_migrations|perimetro|lavori_stampa|stampanti|dispositivi|scontrin|chiusur|fatture_emesse|allarmi|stato_lavori|costo_modello|consumi|letture_|invii_|dettature|azioni_|tipi_azione|impostazioni|user_|scheda_|domande_archivio|avvisi_banca|consegne_|email_|segnalazioni_fiscali|privacy_|fiscal|vincoli_|zz|_prova|lavori_|pos_devices|silenzi_|employee_documents)';
  -- Operazioni che fanno uscire qualcosa, toccano accessi o il fiscale, o sono della macchina.
  v_operazioni_no constant text := '(chiave|chiavi|(^|_)pin(_|$)|ruolo|utente|user_|accesso|segreto|ripristin|azzera|svuota|^memo_|^voce_|dettatura|^is_|_ai(_|$)|stampa|scontrin|fiscal|chiusura|^chiudi_(anno|mese)$|emetti|invio|bozza_fattura|clienti_fattura|scheda_|telegram|email|mail|_pec|sdi|invia|spedisc|accoda|notif|send_|documento|document|^import_|(^|_)posta(_|$)|ponte|allarme|lavoro_dispositivo)';
  v_tabelle jsonb;
  v_operazioni jsonb;
begin
  if not is_titolare() then
    raise exception 'MEMO: le modifiche sono solo del titolare.';
  end if;

  select jsonb_object_agg(c.relname, jsonb_build_object(
           'commento', left(obj_description(c.oid, 'pg_class'), 160),
           'colonne', (select jsonb_agg(a.attname order by a.attnum) from pg_attribute a
                        where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                          and has_column_privilege('authenticated', c.oid, a.attnum, 'SELECT')),
           'si_inseriscono', (select jsonb_agg(a.attname order by a.attnum) from pg_attribute a
                        where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                          and has_column_privilege('authenticated', c.oid, a.attnum, 'INSERT')),
           'si_modificano', (select jsonb_agg(a.attname order by a.attnum) from pg_attribute a
                        where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                          and has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE')),
           -- Chi trascina via altre righe non si cancella da qui: la scheda non le mostrerebbe.
           'si_cancella', has_table_privilege('authenticated', c.oid, 'DELETE')
             and not exists (select 1 from pg_constraint f where f.confrelid = c.oid and f.contype = 'f' and f.confdeltype in ('c','n','d')),
           'regole', (select jsonb_agg(x.r) from (
                        select pg_get_constraintdef(k.oid) as r from pg_constraint k
                         where k.conrelid = c.oid and k.contype = 'c'
                        union all
                        select a.attname || ' ammette: ' || (select string_agg(e.enumlabel, ', ' order by e.enumsortorder)
                                                               from pg_enum e where e.enumtypid = a.atttypid)
                          from pg_attribute a join pg_type t on t.oid = a.atttypid and t.typtype = 'e'
                         where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) x)))
    into v_tabelle
    from pg_class c
   where c.relnamespace = 'public'::regnamespace
     and c.relkind = 'r'
     and c.relname !~ v_tavole_no
     and has_any_column_privilege('authenticated', c.oid, 'SELECT')
     -- Una tavola con righe che si possono riservare all'AI resta fuori intera.
     and not exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'no_ai' and not a.attisdropped);

  select jsonb_object_agg(p.proname, jsonb_build_object(
           'argomenti', pg_get_function_arguments(p.oid),
           'commento', left(obj_description(p.oid, 'pg_proc'), 160)))
    into v_operazioni
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.prokind = 'f'
     and p.provolatile = 'v'
     and p.prorettype <> 'trigger'::regtype
     and p.proname !~ v_operazioni_no
     and has_function_privilege('authenticated', p.oid, 'EXECUTE');

  return jsonb_build_object('tabelle', coalesce(v_tabelle, '{}'::jsonb), 'operazioni', coalesce(v_operazioni, '{}'::jsonb));
end;
$$;

comment on function memo_catalogo_scritture() is
  'L''elenco di tavole, campi scrivibili, valori ammessi e operazioni che MEMO puo'' proporre. Solo del titolare.';
revoke all on function memo_catalogo_scritture() from public, anon;
grant execute on function memo_catalogo_scritture() to authenticated;

insert into perimetro_registro (tabella, dentro, ragione)
values ('memo_proposte', false, 'Le proposte di MEMO in attesa del si'' del titolare: storico di servizio, non dati del locale.')
on conflict (tabella) do nothing;

do $verifica$
declare
  v_titolare uuid;
  v_cat jsonb;
  v_nome text;
begin
  if has_table_privilege('anon', 'public.memo_proposte', 'SELECT')
     or has_table_privilege('authenticated', 'public.memo_proposte', 'DELETE')
     or has_column_privilege('authenticated', 'public.memo_proposte', 'valori', 'UPDATE')
     or has_function_privilege('anon', 'public.memo_catalogo_scritture()', 'EXECUTE') then
    raise exception 'VERIFICA: memo_proposte o il suo catalogo hanno permessi di troppo.';
  end if;

  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then
    raise notice 'verifica del catalogo saltata: nessun titolare in questo database';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
  v_cat := memo_catalogo_scritture();
  perform set_config('request.jwt.claims', null, true);

  if not (v_cat->'tabelle' ? 'tasks' and v_cat->'tabelle' ? 'bozze_ricetta') then
    raise exception 'VERIFICA: nel catalogo mancano le tavole di tutti i giorni.';
  end if;
  foreach v_nome in array array['user_roles','scheda_voci','domande_archivio','avvisi_banca','memo_proposte','memo_messaggi','documents','deleted_records','lavori_stampa','applied_migrations'] loop
    if v_cat->'tabelle' ? v_nome then
      raise exception 'VERIFICA: «%» non deve stare nel catalogo delle modifiche.', v_nome;
    end if;
  end loop;
  select k into v_nome from jsonb_object_keys(v_cat->'operazioni') k
   where k ~ '(invia|invio|emetti|spedisci|accoda|telegram|email|stampa|chiave|(^|_)pin(_|$))' limit 1;
  if v_nome is not null then
    raise exception 'VERIFICA: l''operazione «%» non deve stare nel catalogo delle modifiche.', v_nome;
  end if;
  raise notice 'verifica: MEMO puo'' proporre modifiche, senza chiavi, invii e fiscale';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261230000001', 'memo_propone_le_modifiche') on conflict (version) do nothing;
