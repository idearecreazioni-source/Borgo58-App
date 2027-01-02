-- =====================================================================
-- LE CATEGORIE DEL RICETTARIO DIVENTANO DATI — 02/01/2027
-- =====================================================================
--
-- Richiesta di Alessio: aggiungere, rinominare, ordinare e nascondere
-- categorie e sottocategorie dal gestionale. Stessa strada delle categorie
-- dei prodotti (20260827000026): il vocabolario chiuso `recipe_category`
-- diventa una tabella.
--
-- ⚠️ Il CODICE non cambia mai (ci si appoggiano il programma e le funzioni,
-- «finger_food» in testa): rinominare cambia il NOME.
-- ⚠️ Una categoria usata non si cancella (le chiavi esterne lo impediscono):
-- si nasconde, e le ricette restano dove sono.
-- =====================================================================

create table if not exists categorie_ricetta (
  codice     text primary key check (codice ~ '^[a-z0-9_]{1,60}$'),
  nome       text not null unique check (btrim(nome) <> '' and char_length(nome) <= 60),
  ordine     int not null default 100,
  attiva     boolean not null default true,
  in_menu    boolean not null default false,
  di_sistema boolean not null default false,
  constraint il_finger_non_ha_una_sezione check (codice <> 'finger_food' or not in_menu)
);

insert into categorie_ricetta (codice, nome, ordine, in_menu, di_sistema) values
  ('antipasto', 'Antipasto', 10, true, true),
  ('primo', 'Primo', 20, true, true),
  ('secondo', 'Secondo', 30, true, true),
  ('dolce', 'Dolce', 40, true, true),
  ('pani_derivati', 'Pani e derivati', 50, false, true),
  ('finger_food', 'Finger food', 60, false, true)
on conflict (codice) do nothing;

create table if not exists sottocategorie_ricetta (
  id        uuid primary key default gen_random_uuid(),
  categoria text not null references categorie_ricetta(codice),
  nome      text not null check (btrim(nome) <> '' and char_length(nome) <= 60),
  ordine    int not null default 100,
  attiva    boolean not null default true,
  unique (categoria, nome)
);

alter table categorie_ricetta enable row level security;
alter table sottocategorie_ricetta enable row level security;
revoke all on categorie_ricetta, sottocategorie_ricetta from public, anon, authenticated;
grant select, insert, update, delete on categorie_ricetta, sottocategorie_ricetta to authenticated;

drop policy if exists categorie_ricetta_select on categorie_ricetta;
create policy categorie_ricetta_select on categorie_ricetta for select to authenticated using (true);
drop policy if exists categorie_ricetta_scrittura on categorie_ricetta;
create policy categorie_ricetta_scrittura on categorie_ricetta for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));
drop policy if exists sottocategorie_ricetta_select on sottocategorie_ricetta;
create policy sottocategorie_ricetta_select on sottocategorie_ricetta for select to authenticated using (true);
drop policy if exists sottocategorie_ricetta_scrittura on sottocategorie_ricetta;
create policy sottocategorie_ricetta_scrittura on sottocategorie_ricetta for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));

-- La vista della sala dipende da menu_items.category: si toglie e si rimette uguale.
drop view if exists menu_items_display;
alter table recipes alter column category type text using category::text;
alter table bozze_ricetta alter column categoria type text using categoria::text;
alter table menu_items alter column category type text using category::text;
alter table daily_menu_items alter column category type text using category::text;
create view menu_items_display as
  select mi.id, mi.recipe_id, r.name as recipe_name, mi.category, mi.selling_price
    from menu_items mi
    join menus m on m.id = mi.menu_id and m.is_active
    join recipes r on r.id = mi.recipe_id
   order by mi."position";
revoke all on menu_items_display from public, anon, authenticated, service_role;
grant select, insert, update, delete on menu_items_display to authenticated;

alter table recipes add constraint recipes_categoria_nota
  foreign key (category) references categorie_ricetta(codice);
alter table bozze_ricetta add constraint bozze_categoria_nota
  foreign key (categoria) references categorie_ricetta(codice);
alter table menu_items add constraint menu_items_categoria_nota
  foreign key (category) references categorie_ricetta(codice);
alter table daily_menu_items add constraint daily_menu_categoria_nota
  foreign key (category) references categorie_ricetta(codice);

-- Le sottocategorie scritte a mano finora entrano nell'elenco.
update recipes set subcategory = nullif(btrim(subcategory), '') where subcategory is distinct from nullif(btrim(subcategory), '');
insert into sottocategorie_ricetta (categoria, nome)
  select distinct category, subcategory from recipes where subcategory is not null and category is not null
on conflict (categoria, nome) do nothing;

alter table bozze_ricetta add column if not exists sottocategoria text;
grant insert (sottocategoria), update (sottocategoria) on bozze_ricetta to authenticated;
alter table recipes add constraint recipes_sottocategoria_nota
  foreign key (category, subcategory) references sottocategorie_ricetta(categoria, nome) on update cascade;
alter table bozze_ricetta add constraint bozze_sottocategoria_nota
  foreign key (categoria, sottocategoria) references sottocategorie_ricetta(categoria, nome) on update cascade;

-- Cambiando categoria, una sottocategoria dell'altra non resta attaccata.
create or replace function sottocategoria_della_sua_categoria() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if tg_table_name = 'recipes' then
    if new.category is distinct from old.category and new.subcategory is not distinct from old.subcategory
       and not exists (select 1 from sottocategorie_ricetta s where s.categoria = new.category and s.nome = new.subcategory) then
      new.subcategory := null;
    end if;
  else
    if new.categoria is distinct from old.categoria and new.sottocategoria is not distinct from old.sottocategoria
       and not exists (select 1 from sottocategorie_ricetta s where s.categoria = new.categoria and s.nome = new.sottocategoria) then
      new.sottocategoria := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_recipes_sottocategoria on recipes;
create trigger trg_recipes_sottocategoria before update on recipes
  for each row execute function sottocategoria_della_sua_categoria();
drop trigger if exists trg_bozze_sottocategoria on bozze_ricetta;
create trigger trg_bozze_sottocategoria before update on bozze_ricetta
  for each row execute function sottocategoria_della_sua_categoria();

create or replace function custodisci_categoria_ricetta() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if tg_op = 'DELETE' then
    if old.di_sistema then
      raise exception '«%» è una categoria di partenza: non si cancella, si può nascondere.', old.nome;
    end if;
    return old;
  end if;
  if new.codice <> old.codice or new.di_sistema <> old.di_sistema then
    raise exception 'Di una categoria si cambia il nome, non il codice.';
  end if;
  -- Togliendola dal menu, i piatti già in carta sparirebbero dalle sezioni.
  if old.in_menu and not new.in_menu and (
       exists (select 1 from menu_items where category = old.codice)
    or exists (select 1 from daily_menu_items where category = old.codice)) then
    raise exception 'In «%» ci sono piatti in un menu: toglili prima di levarla da menu e sala.', old.nome;
  end if;
  return new;
end $$;
drop trigger if exists trg_categorie_ricetta_custodia on categorie_ricetta;
create trigger trg_categorie_ricetta_custodia before update or delete on categorie_ricetta
  for each row execute function custodisci_categoria_ricetta();

-- Le funzioni che nominavano il tipo: si correggono nel testo vivo, e ci si
-- ferma se il testo atteso non c'è.
do $riscrivi$
declare
  v_fn text; v_da text; v_a text; v_def text;
  v_cambi text[][] := array[
    ['crea_bozza_da_lettura', 'v_categoria recipe_category;', 'v_categoria text;'],
    ['crea_bozza_da_lettura', $q$v_categoria := nullif(p_bozza ->> 'categoria', '')::recipe_category;$q$,
       $q$v_categoria := nullif(p_bozza ->> 'categoria', '');
    if v_categoria is not null and not exists (select 1 from categorie_ricetta where codice = v_categoria) then
      raise exception 'La categoria «%» non esiste nel Ricettario.', v_categoria;
    end if;$q$],
    ['fai_azione_dettata', $q$(p_dati->>'categoria')::recipe_category,$q$, $q$(p_dati->>'categoria'),$q$],
    ['promuovi_bozza_ricetta', 'insert into recipes (name, category, portions_yield,', 'insert into recipes (name, category, subcategory, portions_yield,'],
    ['promuovi_bozza_ricetta', 'values (btrim(v_bozza.titolo), v_bozza.categoria,', 'values (btrim(v_bozza.titolo), v_bozza.categoria, v_bozza.sottocategoria,'],
    ['vocabolari_per_assistente',
       $q$(select to_jsonb(v.valori) from vocabolari_chiusi() v
                           where v.tabella = 'recipes' and v.colonna = 'category' limit 1)$q$,
       $q$(select jsonb_agg(c.codice order by c.ordine) from categorie_ricetta c where c.attiva)$q$]
  ];
begin
  for i in 1 .. array_length(v_cambi, 1) loop
    v_fn := v_cambi[i][1]; v_da := v_cambi[i][2]; v_a := v_cambi[i][3];
    select pg_get_functiondef(oid) into strict v_def from pg_proc
     where proname = v_fn and pronamespace = 'public'::regnamespace;
    v_def := replace(v_def, E'\r', '');
    v_da := replace(v_da, E'\r', '');
    if position(v_da in v_def) = 0 then
      raise exception 'In % non trovo il testo da cambiare (%).', v_fn, i;
    end if;
    execute replace(v_def, v_da, replace(v_a, E'\r', ''));
  end loop;
end $riscrivi$;

drop type recipe_category;

insert into applied_migrations (version, name)
values ('20261231000009', 'le_categorie_del_ricettario')
on conflict (version) do nothing;
