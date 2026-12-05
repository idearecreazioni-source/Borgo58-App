-- =====================================================================
-- 20261206000001 — IL CONTROLLO DEL TESTO (MEMO, Fase A)
-- =====================================================================
--
-- Piano approvato da Alessio il 29/11/2026: prima di stampare preventivo,
-- preconto e promemoria caparra, un pulsante «Controlla il testo» fa
-- rileggere a MEMO i soli testi liberi (funzione online `controlla-testo`).
-- MEMO segnala e basta: non salva e non corregge.
--
-- Qui entra solo LA SPESA: ogni chiamata si registra e rientra nel tetto
-- unico (`consumi_ai`). Il testo controllato NON si salva.
-- Idempotente, con verifica finale.
-- =====================================================================

create table if not exists controlli_testo (
  id             uuid primary key default gen_random_uuid(),
  esito          text not null,
  modello        text,
  token_domanda  integer not null default 0,
  token_risposta integer not null default 0,
  costo_euro     numeric(10,5),
  creato_il      timestamptz not null default now(),
  creato_da      uuid references auth.users(id) on delete set null,
  constraint controllo_testo_esito_noto check (esito in ('fatto', 'tetto', 'errore')),
  constraint controllo_testo_numeri_sensati
    check (token_domanda >= 0 and token_risposta >= 0 and (costo_euro is null or costo_euro >= 0))
);

comment on table controlli_testo is
  'Ogni volta che MEMO e'' stato chiamato per controllare un testo prima di una stampa: esito, token, costo. Il testo NON si salva. Entra nel tetto unico della spesa (consumi_ai).';
comment on column controlli_testo.costo_euro is
  'Vuoto se il modello non e'' nel listino: la spesa non si e'' potuta calcolare (non e'' zero).';
comment on constraint controllo_testo_esito_noto on controlli_testo is
  'L''esito di un controllo del testo e'' fatto, tetto o errore.';
comment on constraint controllo_testo_numeri_sensati on controlli_testo is
  'Token e costo di un controllo non possono essere negativi.';

create index if not exists idx_controlli_testo_data on controlli_testo (creato_il desc);

alter table controlli_testo enable row level security;
drop policy if exists controlli_testo_titolare_select on controlli_testo;
create policy controlli_testo_titolare_select on controlli_testo
  for select to authenticated
  using ((select is_titolare()));

-- Si scrive SOLO dalla funzione qui sotto; dal browser si legge e basta.
revoke all on controlli_testo from public, anon, authenticated;
grant select on controlli_testo to authenticated;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('controlli_testo', false,
   'Il registro della spesa dei controlli del testo di MEMO. Fuori dal registro delle cancellazioni perche'' dall''app non si cancella: nessun permesso di cancellazione. Fuori dal 06/12/2026.')
on conflict (tabella) do nothing;

create or replace function registra_controllo_testo(
  p_esito          text,
  p_modello        text default null,
  p_token_domanda  integer default 0,
  p_token_risposta integer default 0
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_prezzo costo_modello_ai%rowtype;
  v_costo  numeric := 0;
begin
  if is_titolare() is not true then
    raise exception 'Solo il titolare puo'' usare l''assistente.';
  end if;

  if p_modello is not null then
    select * into v_prezzo from costo_modello_ai where modello = p_modello;
    if found then
      v_costo := round(
        coalesce(p_token_domanda, 0)::numeric  / 1000000 * v_prezzo.euro_milione_in +
        coalesce(p_token_risposta, 0)::numeric / 1000000 * v_prezzo.euro_milione_out, 5);
    else
      v_costo := null;
    end if;
  end if;

  insert into controlli_testo (esito, modello, token_domanda, token_risposta, costo_euro, creato_da)
  values (p_esito, p_modello, coalesce(p_token_domanda, 0), coalesce(p_token_risposta, 0), v_costo, auth.uid());
end $funzione$;

comment on function registra_controllo_testo(text, text, integer, integer) is
  'Registra una chiamata di MEMO per controllare un testo, col costo dal listino. Solo titolare: la chiama la funzione online controlla-testo.';

revoke all on function registra_controllo_testo(text, text, integer, integer) from public, anon, authenticated;
grant execute on function registra_controllo_testo(text, text, integer, integer) to authenticated;

-- Il tetto unico la comprende. Dal corpo VIVO: si aggiunge solo un ramo.
do $f$
declare
  v_def text := replace(pg_get_functiondef('public.consumi_ai()'::regprocedure), E'\r', '');
  v_ancora text := E'  select ''chat'', m.creato_il,';
  v_nuova text := $n$  select 'testo'::text, t.creato_il, t.modello, t.token_domanda, t.token_risposta,
         t.costo_euro, t.costo_euro is not null
    from controlli_testo t
  union all
$n$;
begin
  if v_def like '%controlli_testo%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_ancora, ''))) / length(v_ancora) <> 1 then
    raise exception 'consumi_ai non ha la riga attesa della chat: confronta il corpo vivo prima di applicare.';
  end if;
  execute replace(v_def, v_ancora, v_nuova || v_ancora);
end $f$;
revoke all on function consumi_ai() from public, anon, authenticated;

do $verifica$
declare
  v_def text := pg_get_functiondef('public.consumi_ai()'::regprocedure);
  v_fonti text[];
begin
  if v_def not like '%controlli_testo%' then
    raise exception 'consumi_ai non comprende i controlli del testo.';
  end if;
  if v_def not like '%memo_messaggi%' or v_def not like '%letture_documento%' then
    raise exception 'consumi_ai ha perso una fonte che c''era.';
  end if;
  if has_function_privilege('authenticated', 'public.consumi_ai()', 'execute')
     or has_function_privilege('anon', 'public.consumi_ai()', 'execute') then
    raise exception 'consumi_ai e'' tornata leggibile da fuori.';
  end if;
  if has_function_privilege('anon', 'public.registra_controllo_testo(text, text, integer, integer)'::regprocedure, 'execute') then
    raise exception 'registra_controllo_testo e'' aperta a chi non ha fatto l''accesso.';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.controlli_testo'::regclass) then
    raise exception 'controlli_testo senza protezione per riga.';
  end if;
  if has_table_privilege('authenticated', 'public.controlli_testo', 'insert')
     or has_table_privilege('authenticated', 'public.controlli_testo', 'delete') then
    raise exception 'controlli_testo si scrive o si cancella dal browser.';
  end if;
  select array_agg(tabella) into v_fonti from fonti_ai_scoperte();
  if v_fonti is not null then
    raise exception 'Fonti AI fuori dal conto della spesa: %', v_fonti;
  end if;
end
$verifica$;

insert into applied_migrations (version, name)
values ('20261206000001', 'il_controllo_del_testo') on conflict (version) do nothing;
