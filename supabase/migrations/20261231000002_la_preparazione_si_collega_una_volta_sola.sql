-- 31/12/2026 — scheda ricetta, passo 3: il magazzino.
--
-- Una preparazione si sceglie UNA volta, con la sua quantità, ed è un
-- ingrediente del piatto anche se dentro non è tutto collegato. In cambio:
--   * quello che manca si cerca a qualsiasi profondità (`v_ricette_mancanze`),
--     e il costo si dichiara parziale;
--   * pronta per la carta e menu in uso restano chiusi, e niente può aprire
--     un buco dentro una ricetta che è già in uso;
--   * la quantità di una preparazione si converte nell'unità della sua resa;
--   * una preparazione incompleta non si produce;
--   * i collegamenti «per cucinare» che hanno la quantità diventano ingredienti.

-- Fin qui la dose di una preparazione si leggeva nell'unità della resa, quale
-- che fosse l'unità scritta. Se sono diverse si ferma tutto: convertendo,
-- il numero cambierebbe di significato.
do $esame$
declare v_nomi text;
begin
  if exists (select 1 from applied_migrations where version = '20261231000002') then return; end if;
  select string_agg(distinct '«' || p.name || '»', ', ') into v_nomi
    from recipe_ingredients ri join recipes p on p.id = ri.component_recipe_id
   where p.yield_unit is not null and ri.unit is distinct from p.yield_unit;
  if v_nomi is not null then
    raise exception 'Preparazioni usate con un''unità diversa da quella della resa: %. Vanno guardate prima.', v_nomi;
  end if;
end $esame$;

-- ---- la quantità nell'unità della resa -------------------------------------
-- `null` = non si può sapere (niente resa, o unità che non si convertono).
create or replace function quantita_in_resa(p_quantita numeric, p_unita unit_type, p_preparazione uuid)
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  select p_quantita * unita_conversione(p_unita::text, r.yield_unit::text)
    from recipes r
   where r.id = p_preparazione and r.yield_quantity > 0;
$$;
revoke all on function quantita_in_resa(numeric, unit_type, uuid) from public, anon;
grant execute on function quantita_in_resa(numeric, unit_type, uuid) to authenticated, service_role;

-- ---- cosa manca, a qualsiasi profondità ------------------------------------
create or replace view v_ricette_mancanze with (security_invoker = true) as
with recursive nodi as (
  select r.id as recipe_id, r.id as nodo_id, 0 as profondita from recipes r
  union
  select n.recipe_id, v.component_recipe_id, n.profondita + 1
    from nodi n
    join v_ricetta_righe v on v.recipe_id = n.nodo_id
   where v.component_recipe_id is not null and n.profondita < 10
)
select n.recipe_id, p.name as nome, 'ingredienti da collegare'::text as motivo, n.profondita
  from nodi n join recipes p on p.id = n.nodo_id
 where exists (select 1 from ricetta_ingredienti_da_collegare d where d.recipe_id = n.nodo_id)
union
select n.recipe_id, p.name, 'collegata solo per cucinare', n.profondita + 1
  from nodi n
  join recipe_preparazioni_collegate c on c.recipe_id = n.nodo_id
  join recipes p on p.id = c.preparazione_id
 where not exists (select 1 from recipe_ingredients ri
                    where ri.recipe_id = c.recipe_id and ri.component_recipe_id = c.preparazione_id)
union
select n.recipe_id, p.name, 'senza ingredienti', n.profondita
  from nodi n join recipes p on p.id = n.nodo_id
 where n.profondita > 0
   and not exists (select 1 from recipe_ingredients ri where ri.recipe_id = n.nodo_id)
   and not exists (select 1 from ricetta_ingredienti_da_collegare d where d.recipe_id = n.nodo_id)
union
select n.recipe_id, p.name, 'resa mancante o unità che non si converte', n.profondita + 1
  from nodi n
  join recipe_ingredients ri on ri.recipe_id = n.nodo_id and ri.component_recipe_id is not null
  join recipes p on p.id = ri.component_recipe_id
 where quantita_in_resa(ri.quantity, ri.unit, ri.component_recipe_id) is null;
revoke all on v_ricette_mancanze from public, anon, authenticated;
grant select on v_ricette_mancanze to authenticated;

create or replace view v_ricette_incomplete with (security_invoker = true) as
  select distinct recipe_id from v_ricette_mancanze;

-- La vista di prima, con in più quello che manca dentro le preparazioni.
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
 ), dentro as (
   select m.recipe_id, array_agg(distinct m.nome || ': ' || m.motivo order by m.nome || ': ' || m.motivo) as voci
     from v_ricette_mancanze m
    where m.profondita > 0 and not (m.profondita = 1 and m.motivo = 'collegata solo per cucinare')
    group by m.recipe_id
 )
 select r.id as recipe_id,
        coalesce(d.nomi, '{}'::text[]) as senza_stima,
        coalesce(s.nomi, '{}'::text[]) as preparazioni_non_contate,
        coalesce(x.voci, '{}'::text[]) as da_completare
   from recipes r
   left join senza_dose d on d.recipe_id = r.id
   left join scoperte s on s.recipe_id = r.id
   left join dentro x on x.recipe_id = r.id
  where d.recipe_id is not null or s.recipe_id is not null or x.recipe_id is not null;

-- ---- quando una ricetta è in uso -------------------------------------------
-- Lei, o una che la contiene: pronta per la carta o nel menu attivo.
create or replace function ricetta_in_uso(p_recipe uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  with recursive sopra as (
    select p_recipe as id
    union
    select v.recipe_id from v_ricetta_righe v join sopra s on v.component_recipe_id = s.id
  )
  select exists (
    select 1 from sopra s
     where exists (select 1 from recipes r where r.id = s.id and r.pronta_per_carta)
        or exists (select 1 from menu_items mi join menus m on m.id = mi.menu_id
                    where mi.recipe_id = s.id and m.is_active));
$$;
revoke all on function ricetta_in_uso(uuid) from public, anon;
grant execute on function ricetta_in_uso(uuid) to authenticated, service_role;

-- Quello che manca, in parole; `null` se non manca niente.
create or replace function ricetta_mancanze(p_recipe uuid)
returns text
language sql
stable
security invoker
set search_path = public
as $$
  select string_agg('«' || nome || '» (' || motivo || ')', ', ' order by nome, motivo)
    from v_ricette_mancanze where recipe_id = p_recipe;
$$;
revoke all on function ricetta_mancanze(uuid) from public, anon;
grant execute on function ricetta_mancanze(uuid) to authenticated, service_role;

-- ---- i cancelli ------------------------------------------------------------
-- La preparazione incompleta ora può entrare in una ricetta non in uso.
drop trigger if exists trg_preparazione_con_ingredienti_da_collegare on recipe_ingredients;
drop trigger if exists trg_componente_con_preparazioni_scoperte on recipe_ingredients;

-- Pronta per la carta: niente deve mancare, in fondo a tutto.
create or replace function vieta_pronta_incompleta()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare v_manca text;
begin
  if new.pronta_per_carta and not coalesce(old.pronta_per_carta, false) then
    perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
    v_manca := ricetta_mancanze(new.id);
    if v_manca is not null then
      raise exception 'Per segnarla pronta per la carta manca ancora qualcosa: %.', v_manca;
    end if;
  end if;
  return new;
end $$;
revoke all on function vieta_pronta_incompleta() from public, anon, authenticated;
drop trigger if exists trg_zz_pronta_incompleta on recipes;
create trigger trg_zz_pronta_incompleta
  before update on recipes
  for each row execute function vieta_pronta_incompleta();

-- Dentro una ricetta in uso entrano solo preparazioni complete.
create or replace function vieta_componente_incompleto_in_uso()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare v_manca text; v_nome text;
begin
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
  if not ricetta_in_uso(new.recipe_id) then return new; end if;
  select name into v_nome from recipes where id = new.component_recipe_id;
  v_manca := ricetta_mancanze(new.component_recipe_id);
  if v_manca is null and not exists (select 1 from recipe_ingredients where recipe_id = new.component_recipe_id) then
    v_manca := '«' || v_nome || '» (senza ingredienti)';
  end if;
  if v_manca is null and quantita_in_resa(new.quantity, new.unit, new.component_recipe_id) is null then
    v_manca := '«' || v_nome || '» (resa mancante o unità che non si converte)';
  end if;
  if v_manca is not null then
    raise exception 'La ricetta è in uso e questa preparazione non è completa: %.', v_manca;
  end if;
  return new;
end $$;
revoke all on function vieta_componente_incompleto_in_uso() from public, anon, authenticated;
drop trigger if exists trg_zz_componente_incompleto on recipe_ingredients;
create trigger trg_zz_componente_incompleto
  before insert or update on recipe_ingredients
  for each row when (new.component_recipe_id is not null)
  execute function vieta_componente_incompleto_in_uso();

-- Non si svuota una preparazione che sta dentro una ricetta in uso.
create or replace function vieta_di_svuotare_una_preparazione_in_uso()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
  if exists (select 1 from recipe_ingredients where component_recipe_id = old.recipe_id)
     and not exists (select 1 from recipe_ingredients where recipe_id = old.recipe_id)
     and ricetta_in_uso(old.recipe_id) then
    raise exception 'È l''ultimo ingrediente di una preparazione che sta in un piatto in uso: senza, il costo del piatto diventa sbagliato.';
  end if;
  return null;
end $$;
revoke all on function vieta_di_svuotare_una_preparazione_in_uso() from public, anon, authenticated;
drop trigger if exists trg_zz_non_svuotare on recipe_ingredients;
create trigger trg_zz_non_svuotare
  after delete or update of recipe_id on recipe_ingredients
  for each row execute function vieta_di_svuotare_una_preparazione_in_uso();

-- La resa di una preparazione in uso non si toglie e non cambia famiglia.
create or replace function vieta_resa_che_rompe_un_piatto()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
  if exists (select 1 from recipe_ingredients ri
              where ri.component_recipe_id = new.id
                and (new.yield_quantity is null or new.yield_quantity <= 0
                     or unita_conversione(ri.unit::text, new.yield_unit::text) is null))
     and ricetta_in_uso(new.id) then
    raise exception 'Questa preparazione sta in un piatto in uso: la resa serve, in un''unità che si converte in quella usata nel piatto.';
  end if;
  return new;
end $$;
revoke all on function vieta_resa_che_rompe_un_piatto() from public, anon, authenticated;
drop trigger if exists trg_zz_resa_in_uso on recipes;
create trigger trg_zz_resa_in_uso
  before update of yield_quantity, yield_unit on recipes
  for each row when (old.yield_quantity is distinct from new.yield_quantity
                     or old.yield_unit is distinct from new.yield_unit)
  execute function vieta_resa_che_rompe_un_piatto();

-- ---- le regole di prima, con «in uso» allargato a chi la contiene ----------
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

-- rete-guardie: vieta_da_collegare_su_ricetta_in_uso — cambia il testo del rifiuto: non basta più stare dentro un'altra ricetta, deve essere in uso.
create or replace function vieta_da_collegare_su_ricetta_in_uso()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ricette_collegamenti'));
  if ricetta_in_uso(new.recipe_id) then
    raise exception 'Questa ricetta è già pronta per la carta, in un menu o dentro un piatto in uso: un ingrediente va collegato al magazzino subito, non lasciato da collegare.';
  end if;
  return new;
end $$;

select pg_temp.sostituisci('public.controlla_preparazione_collegata()'::regprocedure,
  'and (exists (select 1 from recipes where id = new.recipe_id and pronta_per_carta)
          or exists (select 1 from menu_items mi join menus m on m.id = mi.menu_id where mi.recipe_id = new.recipe_id and m.is_active)
          or exists (select 1 from recipe_ingredients where component_recipe_id = new.recipe_id)) then',
  'and ricetta_in_uso(new.recipe_id) then');
select pg_temp.sostituisci('public.vieta_di_scoprire_un_piatto_in_uso()'::regprocedure,
  'and (exists (select 1 from recipes where id = old.recipe_id and pronta_per_carta)
          or exists (select 1 from menu_items mi join menus m on m.id = mi.menu_id where mi.recipe_id = old.recipe_id and m.is_active)
          or exists (select 1 from recipe_ingredients where component_recipe_id = old.recipe_id)) then',
  'and ricetta_in_uso(old.recipe_id) then');

-- ---- le unità: costo, scarico, produzione ----------------------------------
select pg_temp.sostituisci('public.espansione_costo_ricetta(uuid)'::regprocedure,
  'ri.quantity::numeric as multiplier,',
  'case when ri.component_recipe_id is null then ri.quantity::numeric else quantita_in_resa(ri.quantity, ri.unit, ri.component_recipe_id) end as multiplier,');
select pg_temp.sostituisci('public.espansione_costo_ricetta(uuid)'::regprocedure,
  'e.multiplier * ri2.quantity / nullif(comp.yield_quantity, 0),',
  'e.multiplier * case when ri2.component_recipe_id is null then ri2.quantity else quantita_in_resa(ri2.quantity, ri2.unit, ri2.component_recipe_id) end / nullif(comp.yield_quantity, 0),');

select pg_temp.sostituisci('public.fabbisogno_preparazione(uuid, numeric)'::regprocedure,
  '(p_dosi * ri.quantity)::numeric as qta,',
  '(p_dosi * case when ri.component_recipe_id is null then ri.quantity else quantita_in_resa(ri.quantity, ri.unit, ri.component_recipe_id) end)::numeric as qta,');
select pg_temp.sostituisci('public.fabbisogno_preparazione(uuid, numeric)'::regprocedure,
  '(e.qta * ri2.quantity / nullif(comp.yield_quantity, 0)),',
  '(e.qta * case when ri2.component_recipe_id is null then ri2.quantity else quantita_in_resa(ri2.quantity, ri2.unit, ri2.component_recipe_id) end / nullif(comp.yield_quantity, 0)),');

select pg_temp.sostituisci('public.fabbisogno_conto(uuid)'::regprocedure,
  'r.porzioni * ri.quantity / nullif(rec.portions_yield, 0) as multiplier,',
  'r.porzioni * case when ri.component_recipe_id is null then ri.quantity else quantita_in_resa(ri.quantity, ri.unit, ri.component_recipe_id) end / nullif(rec.portions_yield, 0) as multiplier,');
select pg_temp.sostituisci('public.fabbisogno_conto(uuid)'::regprocedure,
  'e.multiplier * ri2.quantity / nullif(comp.yield_quantity, 0),',
  'e.multiplier * case when ri2.component_recipe_id is null then ri2.quantity else quantita_in_resa(ri2.quantity, ri2.unit, ri2.component_recipe_id) end / nullif(comp.yield_quantity, 0),');

select pg_temp.sostituisci('public.prodotti_troppo_piccoli()'::regprocedure,
  'ri.quantity / nullif(r.portions_yield, 0) as mult,',
  'case when ri.component_recipe_id is null then ri.quantity else quantita_in_resa(ri.quantity, ri.unit, ri.component_recipe_id) end / nullif(r.portions_yield, 0) as mult,');
select pg_temp.sostituisci('public.prodotti_troppo_piccoli()'::regprocedure,
  'e.mult * ri2.quantity / nullif(c.yield_quantity, 0),',
  'e.mult * case when ri2.component_recipe_id is null then ri2.quantity else quantita_in_resa(ri2.quantity, ri2.unit, ri2.component_recipe_id) end / nullif(c.yield_quantity, 0),');

-- Cambiare la sola unità ora cambia il costo: va nello storico.
select pg_temp.sostituisci('public.storico_al_cambio_riga()'::regprocedure,
  'elsif new.quantity is distinct from old.quantity then',
  'elsif new.quantity is distinct from old.quantity or new.unit is distinct from old.unit then');
select pg_temp.sostituisci('public.storico_al_cambio_ricetta()'::regprocedure,
  'if new.yield_quantity is distinct from old.yield_quantity then',
  'if new.yield_quantity is distinct from old.yield_quantity or new.yield_unit is distinct from old.yield_unit then');
drop trigger if exists trg_storico_ricetta on recipes;
create trigger trg_storico_ricetta
  after update of yield_quantity, yield_unit, portions_yield on recipes
  for each row execute function storico_al_cambio_ricetta();

-- Lo storico dei costi segna parziale anche quello che manca.
select pg_temp.sostituisci('public.registra_storico_costi(uuid[], text, text)'::regprocedure,
  'where i.current_price = 0;',
  'where i.current_price = 0;
    v_senza := v_senza + (select count(*) from v_ricette_mancanze where recipe_id = v_id);');

-- Una preparazione incompleta non si produce: il lotto avrebbe un costo falso
-- e gli ingredienti mancanti non uscirebbero mai dal magazzino.
select pg_temp.sostituisci('public.registra_produzione(uuid, numeric, numeric, date, text)'::regprocedure,
  'if v_ric.id is null then raise exception ''Preparazione non trovata''; end if;',
  'if v_ric.id is null then raise exception ''Preparazione non trovata''; end if;
  if ricetta_mancanze(p_recipe_id) is not null
     or not exists (select 1 from recipe_ingredients where recipe_id = p_recipe_id) then
    raise exception ''Questa preparazione non si può ancora produrre, manca: %.'',
      coalesce(ricetta_mancanze(p_recipe_id), ''gli ingredienti'');
  end if;');

-- ---- i collegamenti «per cucinare» con la quantità -------------------------
with da_fare as (
  select c.id, c.recipe_id, c.preparazione_id, c.uso,
         quantita_in_resa(c.quantita, c.unita, c.preparazione_id) as quantita, p.yield_unit
    from recipe_preparazioni_collegate c
    join recipes p on p.id = c.preparazione_id
   where not exists (select 1 from recipe_ingredients ri
                      where ri.recipe_id = c.recipe_id and ri.component_recipe_id = c.preparazione_id)
     and round(quantita_in_resa(c.quantita, c.unita, c.preparazione_id), 4) > 0
     and p.recipe_type in ('preparazione', 'finger')
     -- Se un altro uso della stessa preparazione non ha quantità, restano
     -- tutti «per cucinare»: diventando ingrediente uno, l'altro sparirebbe
     -- dal conto senza dirlo.
     and not exists (select 1 from recipe_preparazioni_collegate s
                      where s.recipe_id = c.recipe_id and s.preparazione_id = c.preparazione_id
                        and s.quantita is null)
), messi as (
  insert into recipe_ingredients (recipe_id, component_recipe_id, quantity, unit, prep_note)
  select recipe_id, preparazione_id, quantita, yield_unit, uso from da_fare
  returning recipe_id
)
delete from recipe_preparazioni_collegate c using da_fare f where c.id = f.id;

-- ---- la verifica, su roba propria e annullata -----------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_ente     uuid;
  v_ing      uuid;
  v_base     uuid;
  v_prep     uuid;
  v_piatto   uuid;
  v_msg      text;
  v_costo    numeric;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;
  if has_table_privilege('anon', 'public.v_ricette_mancanze', 'select') then
    raise exception 'VERIFICA (0): aperto agli anonimi.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    select id into v_ente from entities order by created_at limit 1;
    insert into ingredients (name, unit, category, entity_id, alimentare, current_price)
    values ('ZZ verifica riso', 'kg', 'pesce', v_ente, true, 4) returning id into v_ing;
    insert into recipes (name, category, recipe_type, portions_yield, yield_quantity, yield_unit)
    values ('ZZ verifica succo', 'primo', 'preparazione', 1, 1, 'kg') returning id into v_base;
    insert into ricetta_ingredienti_da_collegare (recipe_id, nome) values (v_base, 'ZZ zucca');
    insert into recipes (name, category, recipe_type, portions_yield, yield_quantity, yield_unit)
    values ('ZZ verifica fondo', 'primo', 'preparazione', 1, 2, 'kg') returning id into v_prep;
    insert into recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values (v_prep, v_ing, 1, 'kg');
    insert into recipe_ingredients (recipe_id, component_recipe_id, quantity, unit) values (v_prep, v_base, 1, 'kg');
    insert into recipes (name, category, recipe_type, portions_yield)
    values ('ZZ verifica risotto', 'primo', 'piatto_finito', 1) returning id into v_piatto;
    -- 500 g di una resa di 2 kg con 1 kg di riso: 1 euro, non 1000.
    insert into recipe_ingredients (recipe_id, component_recipe_id, quantity, unit) values (v_piatto, v_prep, 500, 'g');

    select food_cost_base into v_costo from v_recipe_costs where recipe_id = v_piatto;
    if v_costo <> 1 then raise exception 'VERIFICA (1): il costo è %, non 1.', v_costo; end if;
    if not exists (select 1 from v_ricette_incomplete where recipe_id = v_piatto) then
      raise exception 'VERIFICA (2): quello che manca due piani sotto non si vede.'; end if;

    v_msg := null;
    begin update recipes set pronta_per_carta = true where id = v_piatto;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null or v_msg not like '%ZZ verifica succo%' then
      raise exception 'VERIFICA (3): pronta per la carta: %', coalesce(v_msg, 'passata'); end if;

    v_msg := null;
    begin perform registra_produzione(v_prep, 1, 1);
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null or v_msg not like '%non si può ancora produrre%' then
      raise exception 'VERIFICA (4): produzione: %', coalesce(v_msg, 'passata'); end if;

    -- Completata: si può segnare pronta, e poi non si riapre il buco.
    delete from ricetta_ingredienti_da_collegare where recipe_id = v_base;
    insert into recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values (v_base, v_ing, 1, 'kg');
    update recipes set pronta_per_carta = true where id = v_piatto;

    v_msg := null;
    begin insert into ricetta_ingredienti_da_collegare (recipe_id, nome) values (v_base, 'ZZ sale');
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null then raise exception 'VERIFICA (5): aperto un buco sotto un piatto in uso.'; end if;

    v_msg := null;
    begin delete from recipe_ingredients where recipe_id = v_base;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null then raise exception 'VERIFICA (6): svuotata una preparazione in uso.'; end if;

    v_msg := null;
    begin update recipes set yield_unit = 'pz' where id = v_base;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null then raise exception 'VERIFICA (7): cambiata la resa sotto un piatto in uso.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del collegamento unico');
  raise notice 'Fatto: la preparazione si collega una volta sola.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000002', 'la_preparazione_si_collega_una_volta_sola')
on conflict (version) do nothing;
