-- =====================================================================
-- RICETTARIO: ABBINAMENTI E COMMENTI CON DATA SULLE BOZZE — 02/01/2027
-- =====================================================================
-- Un abbinamento NON è un ingrediente: sta in una tabella sua, e non entra
-- in dosi, costo o allergeni. Solo il titolare, come gli appunti.
-- =====================================================================

create table if not exists abbinamenti_ricetta (
  id             uuid primary key default gen_random_uuid(),
  preparazione_id uuid not null constraint abbinamento_preparazione_nota references recipes(id) on delete cascade,
  piatto_id      uuid not null constraint abbinamento_piatto_noto references recipes(id) on delete cascade,
  nota           text constraint abbinamento_nota_corta check (char_length(nota) <= 500),
  stato          text not null default 'idea' constraint abbinamento_stato_noto check (stato in ('idea', 'provato')),
  created_at     timestamptz not null default now(),
  constraint abbinamento_una_volta unique (preparazione_id, piatto_id),
  constraint abbinamento_fra_due check (preparazione_id <> piatto_id)
);
create index if not exists abbinamenti_ricetta_piatto on abbinamenti_ricetta (piatto_id);

create table if not exists bozza_commenti (
  id         uuid primary key default gen_random_uuid(),
  bozza_id   uuid not null constraint commento_della_bozza references bozze_ricetta(id) on delete cascade,
  il         date not null default (now() at time zone 'Europe/Rome')::date,
  testo      text not null constraint commento_scritto check (btrim(testo) <> '' and char_length(testo) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists bozza_commenti_bozza on bozza_commenti (bozza_id);

alter table abbinamenti_ricetta enable row level security;
alter table bozza_commenti enable row level security;
revoke all on abbinamenti_ricetta, bozza_commenti from public, anon, authenticated;
grant select, insert, update, delete on abbinamenti_ricetta, bozza_commenti to authenticated;
create policy abbinamenti_ricetta_titolare on abbinamenti_ricetta
  for all to authenticated using ((select is_titolare())) with check ((select is_titolare()));
create policy bozza_commenti_titolare on bozza_commenti
  for all to authenticated using ((select is_titolare())) with check ((select is_titolare()));

-- Diventata ricetta, i commenti stanno negli appunti della ricetta.
create or replace function custodisci_commento_bozza() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  -- Sopra il primo livello è la cascata di una bozza che si cancella.
  if pg_trigger_depth() = 1 and exists (
       select 1 from bozze_ricetta
        where id = case when tg_op = 'DELETE' then old.bozza_id else new.bozza_id end
          and promossa_il is not null) then
    raise exception 'Questa bozza è già diventata ricetta: i commenti si scrivono negli appunti della ricetta.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists trg_bozza_commenti_custodia on bozza_commenti;
create trigger trg_bozza_commenti_custodia before insert or update or delete on bozza_commenti
  for each row execute function custodisci_commento_bozza();

alter table recipe_appunti drop constraint recipe_appunti_tipo_check;
alter table recipe_appunti add constraint recipe_appunti_tipo_check
  check (tipo in ('cambiamento', 'dubbio', 'nota'));
comment on constraint recipe_appunti_tipo_check on recipe_appunti is
  'Un appunto è un cambiamento, un dubbio o una nota.';

create or replace function porta_i_commenti_nella_ricetta() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if old.promossa_il is null and new.promossa_il is not null and new.ricetta_id is not null then
    insert into recipe_appunti (recipe_id, tipo, il, testo, created_at)
      select new.ricetta_id, 'nota', c.il, c.testo, c.created_at
        from bozza_commenti c where c.bozza_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists trg_bozze_commenti_in_ricetta on bozze_ricetta;
create trigger trg_bozze_commenti_in_ricetta after update on bozze_ricetta
  for each row execute function porta_i_commenti_nella_ricetta();

revoke all on function custodisci_commento_bozza(), porta_i_commenti_nella_ricetta() from public, anon;

comment on table abbinamenti_ricetta is 'Quale preparazione sta bene con quale piatto: idea o provato. Non è un ingrediente.';
comment on table bozza_commenti is 'I commenti con la data su una bozza o un''ispirazione: solo il titolare.';
comment on constraint abbinamento_preparazione_nota on abbinamenti_ricetta is 'La preparazione di questo abbinamento non esiste più.';
comment on constraint abbinamento_piatto_noto on abbinamenti_ricetta is 'Il piatto di questo abbinamento non esiste più.';
comment on constraint abbinamento_nota_corta on abbinamenti_ricetta is 'La nota di un abbinamento è lunga al massimo 500 caratteri.';
comment on constraint abbinamento_stato_noto on abbinamenti_ricetta is 'Un abbinamento è un''idea oppure è provato.';
comment on constraint abbinamento_una_volta on abbinamenti_ricetta is 'Questi due sono già abbinati.';
comment on constraint abbinamento_fra_due on abbinamenti_ricetta is 'Una ricetta non si abbina a se stessa.';
comment on constraint commento_della_bozza on bozza_commenti is 'La bozza di questo commento non esiste più.';
comment on constraint commento_scritto on bozza_commenti is 'Il commento va scritto: non vuoto e al massimo 2000 caratteri.';

insert into perimetro_registro (tabella, dentro, ragione) values
  ('abbinamenti_ricetta', false, 'Appunti di cucina del titolare: nessun denaro.'),
  ('bozza_commenti', false, 'Appunti del titolare sulle bozze.')
on conflict (tabella) do nothing;

do $verifica$
begin
  if has_function_privilege('anon', 'custodisci_commento_bozza()', 'execute')
     or has_function_privilege('anon', 'porta_i_commenti_nella_ricetta()', 'execute') then
    raise exception 'VERIFICA: funzioni aperte alla chiave pubblica.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000014', 'abbinamenti_e_commenti')
on conflict (version) do nothing;
