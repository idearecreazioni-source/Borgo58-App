-- 28/12/2026 — schede ricetta, passo 4b.
--
-- Sulla preparazione: nota sulla resa, produzione in grande, conservazione,
-- rigenerazione, buste. Sul piatto: peso a porzione. Le legge anche lo staff.
--
-- «Cosa è cambiato» e «dubbi» stanno in una tabella a parte, chiusa allo staff
-- nel database: su `recipes` sarebbero leggibili da chiunque sia entrato.

alter table recipes add column if not exists resa_nota text;
alter table recipes add column if not exists produzione_grande text;
alter table recipes add column if not exists conservazione text;
alter table recipes add column if not exists rigenerazione text;
alter table recipes add column if not exists buste text;
alter table recipes add column if not exists peso_porzione_g numeric(10,2);

alter table recipes drop constraint if exists ricetta_note_di_cucina_corte;
alter table recipes add constraint ricetta_note_di_cucina_corte check (
  coalesce(char_length(resa_nota), 0) <= 2000
  and coalesce(char_length(produzione_grande), 0) <= 2000
  and coalesce(char_length(conservazione), 0) <= 2000
  and coalesce(char_length(rigenerazione), 0) <= 2000
  and coalesce(char_length(buste), 0) <= 2000);
alter table recipes drop constraint if exists ricetta_peso_porzione_positivo;
alter table recipes add constraint ricetta_peso_porzione_positivo check (peso_porzione_g > 0);

comment on constraint ricetta_note_di_cucina_corte on recipes is
  'Le note di cucina si tengono sotto i 2000 caratteri l''una.';
comment on constraint ricetta_peso_porzione_positivo on recipes is
  'Il peso a porzione va scritto maggiore di zero, oppure lasciato vuoto.';

create table if not exists recipe_appunti (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references recipes(id) on delete cascade,
  tipo       text not null check (tipo in ('cambiamento', 'dubbio')),
  il         date not null default (now() at time zone 'Europe/Rome')::date,
  testo      text not null check (btrim(testo) <> '' and char_length(testo) <= 2000),
  created_at timestamptz not null default now()
);
comment on table recipe_appunti is
  'Cosa è cambiato in una ricetta e i dubbi aperti: li vede solo il titolare.';
comment on constraint recipe_appunti_tipo_check on recipe_appunti is
  'Un appunto è un cambiamento o un dubbio.';
comment on constraint recipe_appunti_testo_check on recipe_appunti is
  'L''appunto va scritto: non vuoto e al massimo 2000 caratteri.';
create index if not exists recipe_appunti_ricetta on recipe_appunti (recipe_id);

alter table recipe_appunti enable row level security;
drop policy if exists appunti_titolare on recipe_appunti;
create policy appunti_titolare on recipe_appunti
  for all to authenticated using ((select is_titolare())) with check ((select is_titolare()));
revoke all on table recipe_appunti from public, anon, authenticated;
grant select, insert, update, delete on table recipe_appunti to authenticated;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('recipe_appunti', false,
   'Appunti del titolare su una ricetta: il sapere del locale, non un fatto economico. Fuori dal 28/12/2026.')
on conflict (tabella) do nothing;

-- La copia porta le note di cucina; gli appunti restano alla ricetta di prima.
create or replace function pg_temp.sostituisci(p_funzione regprocedure, p_prima text, p_dopo text)
returns void language plpgsql as $$
declare
  v_def   text := replace(pg_get_functiondef(p_funzione), chr(13), '');
  v_prima text := replace(p_prima, chr(13), '');
  v_dopo  text := replace(p_dopo, chr(13), '');
begin
  if position(v_dopo in v_def) > 0 then
    return;
  end if;
  if position(v_prima in v_def) = 0 then
    raise exception 'In % non c''e'' il pezzo da sostituire: %', p_funzione, p_prima;
  end if;
  execute replace(v_def, v_prima, v_dopo);
end $$;

select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'allergeni_archivio, allergeni_archivio_origine',
  'allergeni_archivio, allergeni_archivio_origine, resa_nota, produzione_grande, conservazione, rigenerazione, buste, peso_porzione_g');
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'then null else ''proposti'' end',
  'then null else ''proposti'' end, v_orig.resa_nota, v_orig.produzione_grande, v_orig.conservazione,
    v_orig.rigenerazione, v_orig.buste, v_orig.peso_porzione_g');

-- ---- la verifica, su roba propria e annullata -----------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_ricetta  uuid;
  v_copia    jsonb;
begin
  if has_table_privilege('anon', 'public.recipe_appunti', 'select') then
    raise exception 'VERIFICA (0): gli appunti sono aperti agli anonimi.'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.recipe_appunti'::regclass)
     or exists (select 1 from pg_policies where tablename = 'recipe_appunti' and qual not like '%is_titolare%') then
    raise exception 'VERIFICA (1): gli appunti non sono chiusi al titolare.'; end if;

  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category, recipe_type, portions_yield, conservazione, buste, peso_porzione_g)
    values ('ZZ verifica note', 'primo', 'piatto_finito', 2, '0-4 °C', '500 g', 75)
    returning id into v_ricetta;
    insert into recipe_appunti (recipe_id, tipo, testo) values (v_ricetta, 'dubbio', 'ZZ troppo sale?');

    v_copia := duplica_ricetta(v_ricetta, 'ZZ verifica note - copia');
    if not exists (select 1 from recipes where id = (v_copia ->> 'id')::uuid
                    and conservazione = '0-4 °C' and buste = '500 g' and peso_porzione_g = 75) then
      raise exception 'VERIFICA (2): la copia ha perso le note di cucina.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica delle note di cucina');
  raise notice 'Fatto: note di cucina sulla ricetta, appunti solo per il titolare.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261228000002', 'le_note_di_cucina_e_gli_appunti')
on conflict (version) do nothing;
