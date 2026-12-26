-- 26/12/2026 — «q.b.» per le quantità senza dose (strada A scelta da Alessio).
--
-- Una riga «quanto basta» si legge «q.b.» ovunque. Sugli ingredienti collegati
-- al magazzino si può scrivere una STIMA (facoltativa): con la stima entra nel
-- costo e scarica il magazzino; senza, non fa né l'uno né l'altro, e il costo
-- della ricetta si dichiara parziale.

alter table recipe_ingredients add column if not exists quanto_basta boolean not null default false;
alter table ricetta_ingredienti_da_collegare add column if not exists quanto_basta boolean not null default false;
alter table bozze_ricetta_ingredienti add column if not exists quanto_basta boolean not null default false;

alter table recipe_ingredients alter column quantity drop not null;
alter table recipe_ingredients alter column quantita_lorda drop not null;

-- Senza numero solo se la riga è q.b. ed è un ingrediente (mai una preparazione).
alter table recipe_ingredients drop constraint if exists riga_senza_quantita_solo_se_quanto_basta;
alter table recipe_ingredients add constraint riga_senza_quantita_solo_se_quanto_basta check (
  (quantity is not null and quantita_lorda is not null)
  or (quanto_basta and ingredient_id is not null and quantity is null and quantita_lorda is null)
);

comment on constraint riga_senza_quantita_solo_se_quanto_basta on recipe_ingredients is
  'Manca la quantità: si può lasciare vuota solo su un ingrediente segnato «q.b.».';

-- ---- le funzioni che vanno corrette ----------------------------------------
-- Si parte dalla definizione viva e si sostituisce il pezzo: se il pezzo non
-- c'è più, la migrazione si ferma invece di lasciare le cose a metà.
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

-- Il lordo: se non c'è la quantità non c'è neanche il lordo, e lo scarto è zero.
select pg_temp.sostituisci('public.riflette_lo_scarto()'::regprocedure,
  'begin
  if new.quantita_lorda is null then',
  'begin
  if new.quantity is null then
    new.quantita_lorda := null;
    new.waste_percentage := 0;
    return new;
  end if;

  if new.quantita_lorda is null then');

select pg_temp.sostituisci('public.vieta_quantita_che_sparisce()'::regprocedure,
  'if new.quantity > 0 then',
  'if new.quantity > 0 or (new.quantity is null and new.quanto_basta) then');

select pg_temp.sostituisci('public.storico_al_cambio_riga()'::regprocedure,
  'trim(to_char(old.quantity, ''FM999999990.0999'')) || '' → ''',
  'coalesce(trim(to_char(old.quantity, ''FM999999990.0999'')), ''q.b.'') || '' → ''');
select pg_temp.sostituisci('public.storico_al_cambio_riga()'::regprocedure,
  '|| trim(to_char(new.quantity, ''FM999999990.0999'')) || '' '' || new.unit;',
  '|| coalesce(trim(to_char(new.quantity, ''FM999999990.0999'')), ''q.b.'') || '' '' || new.unit;');

-- Costo e tutto ciò che ne discende: una riga senza numero non esiste.
select pg_temp.sostituisci('public.espansione_costo_ricetta(uuid)'::regprocedure,
  'where ingredient_id is not null;',
  'where ingredient_id is not null and multiplier is not null;');

-- Il conto in sala: senza numero non scende niente (e non nasce una riga vuota).
select pg_temp.sostituisci('public.fabbisogno_conto(uuid)'::regprocedure,
  'where e.ingredient_id is not null
       and not (s.id is not null and s.sostituto_id is null)',
  'where e.ingredient_id is not null
       and e.multiplier is not null
       and not (s.id is not null and s.sostituto_id is null)');

select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'prep_note
  )
  select v_nuova, ingredient_id, component_recipe_id, quantity, quantita_lorda, unit,
         prep_note',
  'prep_note, quanto_basta
  )
  select v_nuova, ingredient_id, component_recipe_id, quantity, quantita_lorda, unit,
         prep_note, quanto_basta');
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'nota, testo_originale)
  select v_nuova, posizione, nome, quantita, unita, nota, testo_originale',
  'nota, testo_originale, quanto_basta)
  select v_nuova, posizione, nome, quantita, unita, nota, testo_originale, quanto_basta');

select pg_temp.sostituisci('public.collega_ingrediente_ricetta(uuid, uuid)'::regprocedure,
  'if v_riga.quantita is null then',
  'if v_riga.quantita is null and not v_riga.quanto_basta then');
-- Un q.b. senza unità prende quella del magazzino.
select pg_temp.sostituisci('public.collega_ingrediente_ricetta(uuid, uuid)'::regprocedure,
  'if v_riga.unita is null
     or',
  'if v_riga.quanto_basta and v_riga.quantita is null then
    select unit::text into v_riga.unita from ingredients where id = p_ingredient_id;
  end if;
  if v_riga.unita is null
     or');
select pg_temp.sostituisci('public.collega_ingrediente_ricetta(uuid, uuid)'::regprocedure,
  'quantity, unit, prep_note)
  values (v_riga.recipe_id, p_ingredient_id, v_riga.quantita, v_riga.unita::unit_type, v_riga.nota)',
  'quantity, unit, prep_note, quanto_basta)
  values (v_riga.recipe_id, p_ingredient_id, v_riga.quantita, v_riga.unita::unit_type, v_riga.nota, v_riga.quanto_basta)');

select pg_temp.sostituisci('public.promuovi_bozza_ricetta(uuid, text, uuid)'::regprocedure,
  'if v_riga.quantita is null then',
  'if v_riga.quanto_basta and v_riga.quantita is null then
      continue;
    end if;
    if v_riga.quantita is null then');
select pg_temp.sostituisci('public.promuovi_bozza_ricetta(uuid, text, uuid)'::regprocedure,
  'quantita, unita, nota, testo_originale)
      values (v_ricetta, v_riga.posizione, btrim(v_riga.nome), v_riga.quantita,
              nullif(btrim(v_riga.unita), ''''), v_riga.nota, v_riga.testo_originale);',
  'quantita, unita, nota, testo_originale, quanto_basta)
      values (v_ricetta, v_riga.posizione, btrim(v_riga.nome), v_riga.quantita,
              nullif(btrim(v_riga.unita), ''''), v_riga.nota, v_riga.testo_originale, v_riga.quanto_basta);');
select pg_temp.sostituisci('public.promuovi_bozza_ricetta(uuid, text, uuid)'::regprocedure,
  'v_unita := v_riga.unita::unit_type;
      insert into recipe_ingredients (recipe_id, ingredient_id, quantity, unit, prep_note)
      values (v_ricetta, v_riga.ingredient_id, v_riga.quantita, v_unita, v_riga.nota);',
  'if v_riga.quanto_basta and v_riga.quantita is null then
        select unit into v_unita from ingredients where id = v_riga.ingredient_id;
      else
        v_unita := v_riga.unita::unit_type;
      end if;
      insert into recipe_ingredients (recipe_id, ingredient_id, quantity, unit, prep_note, quanto_basta)
      values (v_ricetta, v_riga.ingredient_id, v_riga.quantita, v_unita, v_riga.nota, v_riga.quanto_basta);');

-- Magazzino: una riga senza numero non è «un pizzico troppo piccolo».
select pg_temp.sostituisci('public.prodotti_troppo_piccoli()'::regprocedure,
  'where e.ingredient_id is not null
  )',
  'where e.ingredient_id is not null and e.mult is not null
  )');

-- Estrapola: i «q.b.» senza stima non spariscono dalla proposta, si dicono.
select pg_temp.sostituisci('public.estrapola_ricette(jsonb)'::regprocedure,
  '  ),
  insieme as (',
  '    union all
    select q.ingredient_id, i.name::text, i.unit::text, null::numeric, r.titolo,
           ''q.b. senza stima''
      from ric r
      cross join lateral (
        with recursive albero as (
          select ri.ingredient_id, ri.component_recipe_id, ri.quantity, 1 as profondita
            from recipe_ingredients ri where ri.recipe_id = r.id
          union all
          select ri.ingredient_id, ri.component_recipe_id, ri.quantity, a.profondita + 1
            from albero a
            join recipe_ingredients ri on ri.recipe_id = a.component_recipe_id
           where a.profondita < 10
        )
        select distinct a.ingredient_id from albero a
         where a.quantity is null and a.ingredient_id is not null
      ) q
      join ingredients i on i.id = q.ingredient_id
     where coalesce(r.resa, 0) > 0
  ),
  insieme as (');

-- ---- viste -----------------------------------------------------------------
create or replace view recipe_ingredients_display as
 select ri.id as recipe_ingredient_id,
    ri.recipe_id,
    coalesce(i.name, comp.name) as ingredient_name,
    i.category as ingredient_category,
    ri.quantity,
    ri.unit,
    (ri.waste_percentage)::numeric as waste_percentage,
    ri.prep_note,
    coalesce(i.allergens, '{}'::allergen[]) as allergens,
    (ri.component_recipe_id is not null) as is_preparation,
    ri.quantita_lorda,
        case
            when (coalesce(ri.quantita_lorda, (0)::numeric) > (0)::numeric) then round(((ri.quantity / ri.quantita_lorda) * (100)::numeric), 1)
            else (100)::numeric
        end as resa_percento,
    'dichiarata'::text as origine_resa,
    ri.quanto_basta
   from ((recipe_ingredients ri
     left join ingredients i on ((i.id = ri.ingredient_id)))
     left join recipes comp on ((comp.id = ri.component_recipe_id)));

-- Le ricette il cui costo è parziale, anche per colpa di una preparazione.
create or replace view v_ricette_costo_parziale with (security_invoker = true) as
 with recursive albero as (
   select ri.recipe_id, ri.ingredient_id, ri.component_recipe_id, ri.quantity, 1 as profondita
     from recipe_ingredients ri
   union all
   select a.recipe_id, ri.ingredient_id, ri.component_recipe_id, ri.quantity, a.profondita + 1
     from albero a
     join recipe_ingredients ri on ri.recipe_id = a.component_recipe_id
    where a.profondita < 10
 )
 select a.recipe_id,
        array_agg(distinct i.name order by i.name) as senza_stima
   from albero a
   join ingredients i on i.id = a.ingredient_id
  where a.quantity is null
  group by a.recipe_id;

revoke all on v_ricette_costo_parziale from public, anon, authenticated;
grant select on v_ricette_costo_parziale to authenticated;

-- ---- la verifica -----------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['recipe_ingredients', 'ricetta_ingredienti_da_collegare', 'bozze_ricetta_ingredienti'] loop
    if not has_column_privilege('authenticated', 'public.' || t, 'quanto_basta', 'UPDATE')
       or not has_column_privilege('authenticated', 'public.' || t, 'quanto_basta', 'INSERT') then
      raise exception 'Il q.b. di % non si puo'' scrivere', t;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.v_ricette_costo_parziale', 'SELECT') then
    raise exception 'La vista del costo parziale e'' aperta agli anonimi';
  end if;
end $$;

insert into applied_migrations (version, name)
values ('20261226000009', 'il_quanto_basta')
on conflict (version) do nothing;
