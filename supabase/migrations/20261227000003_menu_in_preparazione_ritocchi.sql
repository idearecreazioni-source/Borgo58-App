-- 27/12/2026 — Due ritocchi ai menu in preparazione (dall'esame).
--
-- 1. Chi aggiunge un piatto e chi attiva il menu nello stesso istante non si
--    vedevano: la voce ora legge il menu trattenendolo (for share).
-- 2. MEMO non deve leggere come vero il costo di un piatto incompleto.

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
  'if not exists (select 1 from menus where id = new.menu_id and is_active) then return new; end if;',
  'perform 1 from menus where id = new.menu_id for share;
  if not exists (select 1 from menus where id = new.menu_id and is_active) then return new; end if;');
select pg_temp.sostituisci('public.vieta_uso_con_preparazioni_scoperte()'::regprocedure,
  'if not exists (select 1 from menus where id = new.menu_id and is_active) then return new; end if;',
  'perform 1 from menus where id = new.menu_id for share;
  if not exists (select 1 from menus where id = new.menu_id and is_active) then return new; end if;');
select pg_temp.sostituisci('public.memo_leggi_costo_piatti(text)'::regprocedure,
  '''porzioni'', c.portions_yield, ''costo_ricetta'', c.food_cost_base,',
  '''porzioni'', c.portions_yield,
             ''costo_incompleto'', exists (select 1 from v_ricette_incomplete x where x.recipe_id = r.id),
             ''costo_ricetta'', case when not exists (select 1 from v_ricette_incomplete x where x.recipe_id = r.id) then c.food_cost_base end,');
select pg_temp.sostituisci('public.memo_leggi_costo_piatti(text)'::regprocedure,
  '''costo_porzione'', c.food_cost_portion, ''in_carta'', r.in_carta,',
  '''costo_porzione'', case when not exists (select 1 from v_ricette_incomplete x where x.recipe_id = r.id) then c.food_cost_portion end, ''in_carta'', r.in_carta,');

-- ---- la verifica ----------------------------------------------------------
do $verifica$
begin
  if position('for share' in pg_get_functiondef('public.vieta_menu_con_ingredienti_da_collegare()'::regprocedure)) = 0
     or position('for share' in pg_get_functiondef('public.vieta_uso_con_preparazioni_scoperte()'::regprocedure)) = 0 then
    raise exception 'VERIFICA: la voce di menu non trattiene il menu che legge.';
  end if;
  if position('costo_incompleto' in pg_get_functiondef('public.memo_leggi_costo_piatti(text)'::regprocedure)) = 0 then
    raise exception 'VERIFICA: MEMO legge ancora come veri i costi incompleti.';
  end if;
  raise notice 'Fatto: la voce di menu trattiene il menu, e MEMO dichiara i costi incompleti.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261227000003', 'menu_in_preparazione_ritocchi')
on conflict (version) do nothing;
