-- Revisione del 9/12, punto 8: le schede prodotto spendono e non registravano niente.
-- Stessa forma del controllo del testo (20261206000001): registro, funzione, ramo nel tetto unico.

create table if not exists letture_schede (
  id             uuid primary key default gen_random_uuid(),
  esito          text not null,
  modello        text,
  token_domanda  integer not null default 0,
  token_risposta integer not null default 0,
  costo_euro     numeric(10,5),
  creato_il      timestamptz not null default now(),
  creato_da      uuid references auth.users(id) on delete set null,
  constraint lettura_schede_esito_noto check (esito in ('fatto', 'tetto', 'errore')),
  constraint lettura_schede_numeri_sensati
    check (token_domanda >= 0 and token_risposta >= 0 and (costo_euro is null or costo_euro >= 0))
);

comment on table letture_schede is
  'Ogni volta che l''assistente ha compilato le schede dei prodotti: esito, token, costo. Entra nel tetto unico della spesa (consumi_ai).';
comment on column letture_schede.costo_euro is
  'Vuoto se il modello non e'' nel listino: la spesa non si e'' potuta calcolare (non e'' zero).';
comment on constraint lettura_schede_esito_noto on letture_schede is
  'L''esito di una compilazione delle schede e'' fatto, tetto o errore.';
comment on constraint lettura_schede_numeri_sensati on letture_schede is
  'Token e costo di una compilazione non possono essere negativi.';

create index if not exists idx_letture_schede_data on letture_schede (creato_il desc);

alter table letture_schede enable row level security;
drop policy if exists letture_schede_titolare_select on letture_schede;
create policy letture_schede_titolare_select on letture_schede
  for select to authenticated
  using ((select is_titolare()));

-- Si scrive SOLO dalla funzione qui sotto; dal browser si legge e basta.
revoke all on letture_schede from public, anon, authenticated;
grant select on letture_schede to authenticated;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('letture_schede', false,
   'Il registro della spesa delle schede prodotto. Fuori dal registro delle cancellazioni perche'' dall''app non si cancella: nessun permesso di cancellazione. Fuori dal 10/12/2026.')
on conflict (tabella) do nothing;

create or replace function registra_lettura_schede(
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
  if not (select is_titolare()) then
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

  insert into letture_schede (esito, modello, token_domanda, token_risposta, costo_euro, creato_da)
  values (p_esito, p_modello, coalesce(p_token_domanda, 0), coalesce(p_token_risposta, 0), v_costo, auth.uid());
end $funzione$;

comment on function registra_lettura_schede(text, text, integer, integer) is
  'Registra una compilazione delle schede prodotto, col costo dal listino. Solo titolare: la chiama la funzione online schede-prodotto.';

revoke all on function registra_lettura_schede(text, text, integer, integer) from public, anon, authenticated;
grant execute on function registra_lettura_schede(text, text, integer, integer) to authenticated;

-- Il tetto unico la comprende. Dal corpo VIVO: si aggiunge solo un ramo.
do $f$
declare
  v_def text := replace(pg_get_functiondef('public.consumi_ai()'::regprocedure), E'\r', '');
  v_ancora text := E'  select ''chat'', m.creato_il,';
  v_nuova text := $n$  select 'schede'::text, t.creato_il, t.modello, t.token_domanda, t.token_risposta,
         t.costo_euro, t.costo_euro is not null
    from letture_schede t
  union all
$n$;
begin
  if v_def like '%letture_schede%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_ancora, ''))) / length(v_ancora) <> 1 then
    raise exception 'consumi_ai non ha la riga attesa della chat: confronta il corpo vivo prima di applicare.';
  end if;
  execute replace(v_def, v_ancora, v_nuova || v_ancora);
end $f$;
revoke all on function consumi_ai() from public, anon, authenticated;

do $verifica$
declare
  v_fonti text[];
begin
  if pg_get_functiondef('public.consumi_ai()'::regprocedure) not like '%letture_schede%'
     or pg_get_functiondef('public.consumi_ai()'::regprocedure) not like '%controlli_testo%' then
    raise exception 'consumi_ai non comprende le schede, o ha perso una fonte.';
  end if;
  if has_function_privilege('authenticated', 'public.consumi_ai()', 'execute')
     or has_function_privilege('anon', 'public.registra_lettura_schede(text, text, integer, integer)'::regprocedure, 'execute') then
    raise exception 'permessi della spesa sbagliati.';
  end if;
  if not gesto_del_portiere(pg_get_functiondef('public.registra_lettura_schede(text, text, integer, integer)'::regprocedure)) then
    raise exception 'registra_lettura_schede senza controllo del titolare.';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.letture_schede'::regclass)
     or has_table_privilege('authenticated', 'public.letture_schede', 'insert') then
    raise exception 'letture_schede aperta.';
  end if;
  select array_agg(tabella) into v_fonti from fonti_ai_scoperte();
  if v_fonti is not null then
    raise exception 'Fonti AI fuori dal conto della spesa: %', v_fonti;
  end if;
end
$verifica$;

insert into applied_migrations (version, name)
values ('20261210000005', 'la_spesa_delle_schede')
on conflict do nothing;
