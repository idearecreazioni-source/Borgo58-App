-- 27/12/2026 — Si può lavorare a un menu prima di collegare il magazzino.
--
-- Chiesto da Alessio: comporre il menu dell'apertura con piatti i cui
-- ingredienti non sono ancora collegati. Il blocco resta sul menu ATTIVO (e su
-- «pronta per la carta», che per attivarlo serve): solo i menu in preparazione
-- si aprono. Il costo di quei piatti va dichiarato incompleto da chi lo mostra.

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

select pg_temp.sostituisci('public.vieta_menu_con_ingredienti_da_collegare()'::regprocedure,
  'begin
  select string_agg',
  'begin
  if not exists (select 1 from menus where id = new.menu_id and is_active) then return new; end if;
  select string_agg');
select pg_temp.sostituisci('public.vieta_uso_con_preparazioni_scoperte()'::regprocedure,
  '  elsif tg_table_name = ''menu_items'' then
    v_ricetta := new.recipe_id;',
  '  elsif tg_table_name = ''menu_items'' then
    if not exists (select 1 from menus where id = new.menu_id and is_active) then return new; end if;
    v_ricetta := new.recipe_id;');
select pg_temp.sostituisci('public.vieta_da_collegare_su_ricetta_in_uso()'::regprocedure,
  'exists (select 1 from menu_items where recipe_id = new.recipe_id)',
  'exists (select 1 from menu_items mi join menus m on m.id = mi.menu_id where mi.recipe_id = new.recipe_id and m.is_active)');
select pg_temp.sostituisci('public.controlla_preparazione_collegata()'::regprocedure,
  'exists (select 1 from menu_items where recipe_id = new.recipe_id)',
  'exists (select 1 from menu_items mi join menus m on m.id = mi.menu_id where mi.recipe_id = new.recipe_id and m.is_active)');
select pg_temp.sostituisci('public.vieta_di_scoprire_un_piatto_in_uso()'::regprocedure,
  'exists (select 1 from menu_items where recipe_id = old.recipe_id)',
  'exists (select 1 from menu_items mi join menus m on m.id = mi.menu_id where mi.recipe_id = old.recipe_id and m.is_active)');

-- Quali ricette hanno un costo che non dice tutto: ingredienti da collegare, o
-- preparazioni collegate solo per cucinare.
create or replace view v_ricette_incomplete with (security_invoker = true) as
  select recipe_id from ricetta_ingredienti_da_collegare
  union
  select c.recipe_id from recipe_preparazioni_collegate c
   where not exists (select 1 from recipe_ingredients ri
                      where ri.recipe_id = c.recipe_id and ri.component_recipe_id = c.preparazione_id);
revoke all on v_ricette_incomplete from public, anon, authenticated;
grant select on v_ricette_incomplete to authenticated;

-- ---- la verifica, su roba propria e annullata -----------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_piatto   uuid;
  v_menu     uuid;
  v_msg      text;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;
  if has_table_privilege('anon', 'public.v_ricette_incomplete', 'select') then
    raise exception 'VERIFICA (0): aperto agli anonimi.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category, recipe_type, portions_yield)
    values ('ZZ verifica menu in preparazione', 'primo', 'piatto_finito', 4) returning id into v_piatto;
    insert into ricetta_ingredienti_da_collegare (recipe_id, nome) values (v_piatto, 'ZZ riso');
    insert into menus (name, is_active) values ('ZZ verifica menu in preparazione', false) returning id into v_menu;

    insert into menu_items (menu_id, recipe_id, category, selling_price) values (v_menu, v_piatto, 'primo', 12);
    if not exists (select 1 from v_ricette_incomplete where recipe_id = v_piatto) then
      raise exception 'VERIFICA (1): il piatto non risulta incompleto.'; end if;
    insert into ricetta_ingredienti_da_collegare (recipe_id, nome) values (v_piatto, 'ZZ brodo');

    v_msg := null;
    begin update menus set is_active = true where id = v_menu;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null then raise exception 'VERIFICA (2): attivato un menu con un piatto incompleto.'; end if;

    v_msg := null;
    begin update recipes set pronta_per_carta = true where id = v_piatto;
    exception when others then v_msg := sqlerrm; end;
    if v_msg is null or v_msg not like '%ZZ riso%' then
      raise exception 'VERIFICA (3): pronta per la carta: %', coalesce(v_msg, 'passata'); end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica dei menu in preparazione');
  raise notice 'Fatto: nei menu in preparazione entrano anche i piatti non collegati; in quelli attivi no.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261227000002', 'nel_menu_in_preparazione_entrano_tutti')
on conflict (version) do nothing;
