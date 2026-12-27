-- 27/12/2026 — Schede ricetta complete, passo 1: il collegamento «per cucinare».
--
-- Una preparazione si può collegare a un piatto per CONSULTARLA mentre si
-- cucina, anche se i suoi ingredienti non sono ancora collegati al magazzino.
-- NON conta nel costo né nello scarico. Finché non c'è anche il componente
-- vero (lo stesso piatto, la stessa preparazione in recipe_ingredients) il
-- collegamento è «scoperto»: il costo è parziale e il piatto non va in carta,
-- in un menu o dentro un'altra ricetta. Gli allergeni invece contano sempre.

create table if not exists recipe_preparazioni_collegate (
  id             uuid primary key default gen_random_uuid(),
  recipe_id      uuid not null references recipes(id) on delete cascade,
  preparazione_id uuid not null references recipes(id) on delete restrict,
  -- «per mantecare», «filo finale»: la stessa preparazione può comparire due volte.
  uso            text,
  quantita       numeric,
  unita          unit_type,
  posizione      integer not null default 0,
  created_at     timestamptz not null default now(),
  constraint collegata_non_se_stessa check (recipe_id <> preparazione_id),
  constraint collegata_quantita_positiva check (quantita is null or quantita > 0),
  constraint collegata_quantita_con_unita check ((quantita is null) = (unita is null))
);
comment on constraint collegata_non_se_stessa on recipe_preparazioni_collegate is
  'Una ricetta non può essere preparazione di se stessa.';
comment on constraint collegata_quantita_positiva on recipe_preparazioni_collegate is
  'La quantità di una preparazione va scritta maggiore di zero, oppure lasciata vuota.';
comment on constraint collegata_quantita_con_unita on recipe_preparazioni_collegate is
  'Quantità e unità vanno scritte insieme.';
comment on constraint recipe_preparazioni_collegate_recipe_id_fkey on recipe_preparazioni_collegate is
  'Il piatto a cui si collega la preparazione non esiste più.';
comment on constraint recipe_preparazioni_collegate_preparazione_id_fkey on recipe_preparazioni_collegate is
  'Questa preparazione è collegata a un piatto per cucinare: togli prima il collegamento.';

create index if not exists recipe_preparazioni_collegate_piatto on recipe_preparazioni_collegate (recipe_id);
create index if not exists recipe_preparazioni_collegate_preparazione on recipe_preparazioni_collegate (preparazione_id);

alter table recipe_preparazioni_collegate enable row level security;
drop policy if exists collegate_select on recipe_preparazioni_collegate;
create policy collegate_select on recipe_preparazioni_collegate
  for select to authenticated using (true);
drop policy if exists collegate_ins_titolare on recipe_preparazioni_collegate;
create policy collegate_ins_titolare on recipe_preparazioni_collegate
  for insert to authenticated with check ((select is_titolare()));
drop policy if exists collegate_upd_titolare on recipe_preparazioni_collegate;
create policy collegate_upd_titolare on recipe_preparazioni_collegate
  for update to authenticated using ((select is_titolare())) with check ((select is_titolare()));
drop policy if exists collegate_del_titolare on recipe_preparazioni_collegate;
create policy collegate_del_titolare on recipe_preparazioni_collegate
  for delete to authenticated using ((select is_titolare()));
revoke all on table recipe_preparazioni_collegate from public, anon, authenticated;
grant select, insert, update, delete on table recipe_preparazioni_collegate to authenticated;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('recipe_preparazioni_collegate', false,
   'Parte di una ricetta, come recipe_ingredients: il sapere del locale, non un fatto economico. Fuori dal 27/12/2026.')
on conflict (tabella) do nothing;

-- Le righe di una ricetta come le vede chi la CUCINA: quelle vere più le
-- preparazioni collegate. Per allergeni e giri su se stessi, MAI per i soldi.
create or replace view v_ricetta_righe with (security_invoker = true) as
  select recipe_id, ingredient_id, component_recipe_id from recipe_ingredients
  union all
  -- Una volta sola: due usi, o il collegamento già coperto dal componente, non
  -- devono far comparire due volte la stessa preparazione.
  select distinct c.recipe_id, null::uuid, c.preparazione_id
    from recipe_preparazioni_collegate c
   where not exists (select 1 from recipe_ingredients ri
                      where ri.recipe_id = c.recipe_id and ri.component_recipe_id = c.preparazione_id);
revoke all on v_ricetta_righe from public, anon, authenticated;
grant select on v_ricetta_righe to authenticated;

-- ---- allergeni ------------------------------------------------------------
create or replace view v_recipe_allergens as
with recursive nodi as (
  select r.id as root_recipe_id, r.id as recipe_id, 0 as depth
    from recipes r
  union all
  select n.root_recipe_id, ri.component_recipe_id, n.depth + 1
    from nodi n
    join v_ricetta_righe ri on ri.recipe_id = n.recipe_id
   where ri.component_recipe_id is not null and n.depth < 10
), righe as (
  select n.root_recipe_id,
         i.allergens as contiene,
         array(select t from unnest(i.allergeni_tracce) t where not (t = any (i.allergens))) as tracce,
         coalesce(i.origine_allergeni, 'mai_guardati') <> all (array['confermati', 'etichetta', 'stimati']) as da_verificare,
         i.name as nome
    from nodi n
    join recipe_ingredients ri on ri.recipe_id = n.recipe_id
    join ingredients i on i.id = ri.ingredient_id
  union all
  select n.root_recipe_id,
         rc.allergeni_archivio,
         '{}'::allergen[],
         rc.allergeni_archivio is null or rc.allergeni_archivio_origine is distinct from 'confermati',
         'ingredienti scritti a parole di «' || rc.name || '»'
    from nodi n
    join recipes rc on rc.id = n.recipe_id
   where exists (select 1 from ricetta_ingredienti_da_collegare d where d.recipe_id = rc.id)
  union all
  select n.root_recipe_id,
         rc.allergeni_archivio,
         '{}'::allergen[],
         rc.allergeni_archivio is null or rc.allergeni_archivio_origine is distinct from 'confermati',
         'ingredienti non ancora scritti di «' || rc.name || '»'
    from nodi n
    join recipes rc on rc.id = n.recipe_id
   where not exists (select 1 from recipe_ingredients ri where ri.recipe_id = rc.id)
     and not exists (select 1 from ricetta_ingredienti_da_collegare d where d.recipe_id = rc.id)
)
select righe.root_recipe_id as recipe_id,
       coalesce(array_agg(distinct a.a order by a.a) filter (where a.a is not null), '{}'::allergen[]) as allergens,
       coalesce(bool_or(righe.da_verificare), false) as allergeni_da_verificare,
       coalesce(array_agg(distinct righe.nome) filter (where righe.da_verificare), '{}'::text[]) as ingredienti_da_verificare,
       coalesce(array_agg(distinct t.t order by t.t) filter (where t.t is not null), '{}'::allergen[]) as tracce
  from righe
  left join lateral unnest(righe.contiene) a(a) on true
  left join lateral unnest(righe.tracce) t(t) on true
 group by righe.root_recipe_id;


-- ---- il costo si dichiara parziale ----------------------------------------
create or replace view v_ricette_costo_parziale with (security_invoker = true) as
 with recursive albero as (
   select ri.recipe_id, ri.ingredient_id, ri.component_recipe_id, ri.quantity, 1 as profondita
     from recipe_ingredients ri
   union all
   select a.recipe_id, ri.ingredient_id, ri.component_recipe_id, ri.quantity, a.profondita + 1
     from albero a
     join recipe_ingredients ri on ri.recipe_id = a.component_recipe_id
    where a.profondita < 10
 ), senza_dose as (
   select a.recipe_id, array_agg(distinct i.name order by i.name) as nomi
     from albero a
     join ingredients i on i.id = a.ingredient_id
    where a.quantity is null
    group by a.recipe_id
 ), scoperte as (
   select c.recipe_id, array_agg(distinct p.name order by p.name) as nomi
     from recipe_preparazioni_collegate c
     join recipes p on p.id = c.preparazione_id
    where not exists (select 1 from recipe_ingredients ri
                       where ri.recipe_id = c.recipe_id and ri.component_recipe_id = c.preparazione_id)
    group by c.recipe_id
 )
 select coalesce(d.recipe_id, s.recipe_id) as recipe_id,
        coalesce(d.nomi, '{}'::text[]) as senza_stima,
        coalesce(s.nomi, '{}'::text[]) as preparazioni_non_contate
   from senza_dose d
   full join scoperte s on s.recipe_id = d.recipe_id;
revoke all on v_ricette_costo_parziale from public, anon, authenticated;
grant select on v_ricette_costo_parziale to authenticated;

-- ---- i cancelli -----------------------------------------------------------
create or replace function vieta_uso_con_preparazioni_scoperte()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ricetta uuid;
  v_nomi    text;
begin
  if tg_table_name = 'recipes' then
    if not new.pronta_per_carta or coalesce(old.pronta_per_carta, false) then return new; end if;
    v_ricetta := new.id;
  elsif tg_table_name = 'menu_items' then
    v_ricetta := new.recipe_id;
  else
    v_ricetta := new.component_recipe_id;
  end if;
  -- Lo stesso lucchetto di chi scrive i collegamenti: due gesti nello stesso
  -- istante non devono vedere ciascuno il mondo di prima dell'altro.
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
  select string_agg(distinct '«' || p.name || '»', ', ') into v_nomi
    from recipe_preparazioni_collegate c
    join recipes p on p.id = c.preparazione_id
   where c.recipe_id = v_ricetta
     and not exists (select 1 from recipe_ingredients ri
                      where ri.recipe_id = c.recipe_id and ri.component_recipe_id = c.preparazione_id);
  if v_nomi is not null then
    raise exception 'Queste preparazioni sono collegate solo per cucinare e non entrano nel costo: %. Prima vanno collegate anche come ingredienti della ricetta.', v_nomi;
  end if;
  return new;
end $$;
revoke all on function vieta_uso_con_preparazioni_scoperte() from public, anon, authenticated;

drop trigger if exists trg_pronta_con_preparazioni_scoperte on recipes;
create trigger trg_pronta_con_preparazioni_scoperte
  before update on recipes
  for each row execute function vieta_uso_con_preparazioni_scoperte();
drop trigger if exists trg_menu_con_preparazioni_scoperte on menu_items;
create trigger trg_menu_con_preparazioni_scoperte
  before insert or update on menu_items
  for each row execute function vieta_uso_con_preparazioni_scoperte();
drop trigger if exists trg_componente_con_preparazioni_scoperte on recipe_ingredients;
create trigger trg_componente_con_preparazioni_scoperte
  before insert or update on recipe_ingredients
  for each row when (new.component_recipe_id is not null)
  execute function vieta_uso_con_preparazioni_scoperte();

-- Il collegamento: tipo giusto, nessun giro, e mai scoperto su un piatto già in uso.
create or replace function controlla_preparazione_collegata()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));

  if (select recipe_type from recipes where id = new.preparazione_id) not in ('preparazione', 'finger') then
    raise exception 'Si può collegare solo una preparazione o un finger, non un piatto finito.';
  end if;

  if exists (
    with recursive sotto as (
      select component_recipe_id as id from v_ricetta_righe
       where recipe_id = new.preparazione_id and component_recipe_id is not null
      union
      select r.component_recipe_id from v_ricetta_righe r
        join sotto s on r.recipe_id = s.id
       where r.component_recipe_id is not null
    )
    select 1 from sotto where id = new.recipe_id
  ) then
    raise exception 'Collegamento non consentito: le due ricette finirebbero una dentro l''altra.';
  end if;

  if not exists (select 1 from recipe_ingredients
                  where recipe_id = new.recipe_id and component_recipe_id = new.preparazione_id)
     and (exists (select 1 from recipes where id = new.recipe_id and pronta_per_carta)
          or exists (select 1 from menu_items where recipe_id = new.recipe_id)
          or exists (select 1 from recipe_ingredients where component_recipe_id = new.recipe_id)) then
    raise exception 'Questa ricetta è già pronta per la carta, in un menu o usata come preparazione: la preparazione va aggiunta fra gli ingredienti, non solo collegata per cucinare.';
  end if;
  return new;
end $$;
revoke all on function controlla_preparazione_collegata() from public, anon, authenticated;
drop trigger if exists trg_preparazione_collegata on recipe_preparazioni_collegate;
create trigger trg_preparazione_collegata
  before insert or update on recipe_preparazioni_collegate
  for each row execute function controlla_preparazione_collegata();

-- Togliere il componente vero non deve lasciare scoperto un piatto in uso.
create or replace function vieta_di_scoprire_un_piatto_in_uso()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.component_recipe_id is not distinct from old.component_recipe_id
     and new.recipe_id = old.recipe_id then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
  if exists (select 1 from recipe_preparazioni_collegate
              where recipe_id = old.recipe_id and preparazione_id = old.component_recipe_id)
     and (exists (select 1 from recipes where id = old.recipe_id and pronta_per_carta)
          or exists (select 1 from menu_items where recipe_id = old.recipe_id)
          or exists (select 1 from recipe_ingredients where component_recipe_id = old.recipe_id)) then
    raise exception 'La ricetta è in uso: se togli questa preparazione dagli ingredienti il costo diventa sbagliato. Togli prima anche il collegamento per cucinare.';
  end if;
  return null;
end $$;
revoke all on function vieta_di_scoprire_un_piatto_in_uso() from public, anon, authenticated;
drop trigger if exists trg_non_scoprire_piatto_in_uso on recipe_ingredients;
create trigger trg_non_scoprire_piatto_in_uso
  after delete or update on recipe_ingredients
  for each row when (old.component_recipe_id is not null)
  execute function vieta_di_scoprire_un_piatto_in_uso();

-- L'elenco allergeni d'archivio «confermati» torna da confermare.
create or replace function allergeni_da_riconfermare_per_collegata()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ricetta uuid := case when tg_op = 'DELETE' then old.recipe_id else new.recipe_id end;
begin
  update recipes set allergeni_archivio_origine = 'proposti'
   where id = v_ricetta and allergeni_archivio_origine = 'confermati' and created_at < now();
  return null;
end $$;
revoke all on function allergeni_da_riconfermare_per_collegata() from public, anon, authenticated;
drop trigger if exists trg_allergeni_collegata on recipe_preparazioni_collegate;
create trigger trg_allergeni_collegata
  after insert or delete or update of preparazione_id on recipe_preparazioni_collegate
  for each row execute function allergeni_da_riconfermare_per_collegata();

-- ---- le funzioni che percorrono l'albero ----------------------------------
create or replace function pg_temp.sostituisci(p_funzione regprocedure, p_prima text, p_dopo text)
returns void language plpgsql as $$
declare v_def text := replace(pg_get_functiondef(p_funzione), chr(13), '');
begin
  -- Già sostituito (la migrazione riapplicata): niente da fare.
  if position(replace(p_dopo, chr(13), '') in v_def) > 0 then
    return;
  end if;
  if position(p_prima in v_def) = 0 then
    raise exception 'In % non c''e'' il pezzo da sostituire: %', p_funzione, p_prima;
  end if;
  execute replace(v_def, p_prima, p_dopo);
end $$;

-- I giri su se stessi: il controllo di sempre guarda anche i collegamenti.
select pg_temp.sostituisci('public.check_recipe_component()'::regprocedure,
  'if exists (
    with recursive descendants as (',
  'perform pg_advisory_xact_lock(hashtext(''ricette_collegamenti''));

  if exists (
    with recursive descendants as (');
select pg_temp.sostituisci('public.check_recipe_component()'::regprocedure,
  'from recipe_ingredients ri
      where ri.recipe_id = new.component_recipe_id',
  'from v_ricetta_righe ri
      where ri.recipe_id = new.component_recipe_id');
select pg_temp.sostituisci('public.check_recipe_component()'::regprocedure,
  'from recipe_ingredients ri
      join descendants d',
  'from v_ricetta_righe ri
      join descendants d');

select pg_temp.sostituisci('public.catena_allergeni(uuid)'::regprocedure,
  'from recipe_ingredients ri
     where ri.recipe_id = p_recipe_id',
  'from v_ricetta_righe ri
     where ri.recipe_id = p_recipe_id');
select pg_temp.sostituisci('public.catena_allergeni(uuid)'::regprocedure,
  'join recipe_ingredients ri2', 'join v_ricetta_righe ri2');
select pg_temp.sostituisci('public.ingredienti_con_allergene(uuid, allergen)'::regprocedure,
  'from recipe_ingredients ri
     where ri.recipe_id = p_recipe_id',
  'from v_ricetta_righe ri
     where ri.recipe_id = p_recipe_id');
select pg_temp.sostituisci('public.ingredienti_con_allergene(uuid, allergen)'::regprocedure,
  'join recipe_ingredients ri2', 'join v_ricetta_righe ri2');

-- La copia di una ricetta porta con sé anche i collegamenti.
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'insert into recipe_steps (',
  'insert into recipe_preparazioni_collegate (recipe_id, preparazione_id, uso, quantita, unita, posizione)
  select v_nuova, preparazione_id, uso, quantita, unita, posizione
  from recipe_preparazioni_collegate
  where recipe_id = p_recipe_id;

  insert into recipe_steps (');

-- ---- la verifica, su roba propria e annullata -----------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_piatto   uuid;
  v_prep     uuid;
  v_copia    jsonb;
  v_menu     uuid;
  v_msg      text;
  v_r        record;

begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;
  if has_table_privilege('anon', 'public.recipe_preparazioni_collegate', 'select')
     or has_table_privilege('anon', 'public.v_ricetta_righe', 'select') then
    raise exception 'VERIFICA (0): aperto agli anonimi.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category, recipe_type, portions_yield, yield_quantity, yield_unit,
                         allergeni_archivio, allergeni_archivio_origine)
    values ('ZZ verifica collegate - fonduta', 'primo', 'preparazione', 1, 1, 'kg', array['latte']::allergen[], 'proposti')
    returning id into v_prep;
    insert into ricetta_ingredienti_da_collegare (recipe_id, nome) values (v_prep, 'ZZ panna');
    insert into recipes (name, category, recipe_type, portions_yield)
    values ('ZZ verifica collegate - risotto', 'primo', 'piatto_finito', 10) returning id into v_piatto;
    insert into recipe_preparazioni_collegate (recipe_id, preparazione_id, uso, quantita, unita)
    values (v_piatto, v_prep, 'per mantecare', 250, 'g'), (v_piatto, v_prep, 'filo finale', 150, 'g');

    select * into v_r from v_recipe_allergens where recipe_id = v_piatto;
    if not ('latte' = any (v_r.allergens)) or not v_r.allergeni_da_verificare then
      raise exception 'VERIFICA (1): gli allergeni della preparazione non arrivano al piatto.'; end if;
    select * into v_r from v_ricette_costo_parziale where recipe_id = v_piatto;
    if not found or cardinality(v_r.preparazioni_non_contate) <> 1 then
      raise exception 'VERIFICA (2): il costo non si dichiara parziale.'; end if;

    v_msg := null;
    begin update recipes set pronta_per_carta = true where id = v_piatto;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null or v_msg not like '%solo per cucinare%' then
      raise exception 'VERIFICA (3): pronta per la carta: %', coalesce(v_msg, 'passata'); end if;

    insert into menus (name, is_active) values ('ZZ verifica collegate', false) returning id into v_menu;
    v_msg := null;
    begin insert into menu_items (menu_id, recipe_id, category, selling_price) values (v_menu, v_piatto, 'primo', 12);
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null or v_msg not like '%solo per cucinare%' then
      raise exception 'VERIFICA (4): in menu: %', coalesce(v_msg, 'passata'); end if;

    v_msg := null;
    begin insert into recipe_preparazioni_collegate (recipe_id, preparazione_id) values (v_prep, v_piatto);
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null then raise exception 'VERIFICA (5): un piatto finito si è collegato.'; end if;

    v_copia := duplica_ricetta(v_piatto, 'ZZ verifica collegate - copia');
    if (select count(*) from recipe_preparazioni_collegate where recipe_id = (v_copia ->> 'id')::uuid) <> 2 then
      raise exception 'VERIFICA (6): la copia ha perso i collegamenti.'; end if;

    -- Col componente vero il piatto si sblocca; toglierlo mentre è in uso no.
    delete from ricetta_ingredienti_da_collegare where recipe_id = v_prep;
    insert into recipe_ingredients (recipe_id, component_recipe_id, quantity, unit) values (v_piatto, v_prep, 0.4, 'kg');
    if exists (select 1 from v_ricette_costo_parziale where recipe_id = v_piatto) then
      raise exception 'VERIFICA (7): col componente il costo resta parziale.'; end if;
    update recipes set pronta_per_carta = true where id = v_piatto;
    v_msg := null;
    begin delete from recipe_ingredients where recipe_id = v_piatto and component_recipe_id = v_prep;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null or v_msg not like '%in uso%' then
      raise exception 'VERIFICA (8): tolto il componente a un piatto in uso: %', coalesce(v_msg, 'passata'); end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica delle preparazioni collegate');
  raise notice 'Fatto: le preparazioni si collegano per cucinare, senza aprire scorciatoie sui costi.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261227000001', 'le_preparazioni_collegate_per_cucinare')
on conflict (version) do nothing;
