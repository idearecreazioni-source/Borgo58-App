-- 28/12/2026 — schede ricetta, passo 4a (scelta A di Alessio).
--
-- Su ogni ingrediente: da dove viene la dose (originale, convertito, proposto),
-- a parte la spunta «da provare», e la dose com'era scritta («2 cucchiai»).
-- Devono sopravvivere a bozza → ricetta → collegamento al magazzino → copia.
-- Si aggiusta anche una perdita già presente: la frase originale spariva sulle
-- righe collegate al magazzino.

do $$
declare
  t text;
begin
  foreach t in array array['recipe_ingredients', 'ricetta_ingredienti_da_collegare', 'bozze_ricetta_ingredienti'] loop
    execute format('alter table %I add column if not exists dose_origine text', t);
    execute format('alter table %I add column if not exists da_provare boolean not null default false', t);
    execute format('alter table %I add column if not exists dose_originale text', t);
    execute format('alter table %I drop constraint if exists dose_origine_nota', t);
    execute format('alter table %I add constraint dose_origine_nota check (
      dose_origine is null or dose_origine in (''originale'', ''convertito'', ''proposto''))', t);
    execute format('alter table %I drop constraint if exists dose_originale_corta', t);
    execute format('alter table %I add constraint dose_originale_corta check (char_length(dose_originale) <= 200)', t);
    execute format('comment on constraint dose_origine_nota on %I is %L', t,
      'La provenienza della dose è «originale», «convertito» o «proposto», oppure si lascia vuota.');
    execute format('comment on constraint dose_originale_corta on %I is %L', t,
      'La dose originale si scrive in breve: al massimo 200 caratteri.');
  end loop;
end $$;

alter table recipe_ingredients add column if not exists testo_originale text;

-- ---- le funzioni che copiano le righe --------------------------------------
create or replace function pg_temp.sostituisci(p_funzione regprocedure, p_prima text, p_dopo text)
returns void language plpgsql as $$
declare
  v_def   text := replace(pg_get_functiondef(p_funzione), chr(13), '');
  v_prima text := replace(p_prima, chr(13), '');
  v_dopo  text := replace(p_dopo, chr(13), '');
begin
  -- Già sostituito (la migrazione riapplicata): niente da fare.
  if position(v_dopo in v_def) > 0 then
    return;
  end if;
  if position(v_prima in v_def) = 0 then
    raise exception 'In % non c''e'' il pezzo da sostituire: %', p_funzione, p_prima;
  end if;
  execute replace(v_def, v_prima, v_dopo);
end $$;

select pg_temp.sostituisci('public.promuovi_bozza_ricetta(uuid, text, uuid)'::regprocedure,
  'nota, testo_originale, quanto_basta)
      values (v_ricetta, v_riga.posizione, btrim(v_riga.nome), v_riga.quantita,
              nullif(btrim(v_riga.unita), ''''), v_riga.nota, v_riga.testo_originale, v_riga.quanto_basta);',
  'nota, testo_originale, quanto_basta, dose_origine, da_provare, dose_originale)
      values (v_ricetta, v_riga.posizione, btrim(v_riga.nome), v_riga.quantita,
              nullif(btrim(v_riga.unita), ''''), v_riga.nota, v_riga.testo_originale, v_riga.quanto_basta,
              v_riga.dose_origine, v_riga.da_provare, v_riga.dose_originale);');
select pg_temp.sostituisci('public.promuovi_bozza_ricetta(uuid, text, uuid)'::regprocedure,
  'prep_note, quanto_basta)
      values (v_ricetta, v_riga.ingredient_id, v_riga.quantita, v_unita, v_riga.nota, v_riga.quanto_basta);',
  'prep_note, quanto_basta, testo_originale, dose_origine, da_provare, dose_originale)
      values (v_ricetta, v_riga.ingredient_id, v_riga.quantita, v_unita, v_riga.nota, v_riga.quanto_basta,
              v_riga.testo_originale, v_riga.dose_origine, v_riga.da_provare, v_riga.dose_originale);');

select pg_temp.sostituisci('public.collega_ingrediente_ricetta(uuid, uuid)'::regprocedure,
  'prep_note, quanto_basta)
  values (v_riga.recipe_id, p_ingredient_id, v_riga.quantita, v_riga.unita::unit_type, v_riga.nota, v_riga.quanto_basta)',
  'prep_note, quanto_basta, testo_originale, dose_origine, da_provare, dose_originale)
  values (v_riga.recipe_id, p_ingredient_id, v_riga.quantita, v_riga.unita::unit_type, v_riga.nota, v_riga.quanto_basta,
          v_riga.testo_originale, v_riga.dose_origine, v_riga.da_provare, v_riga.dose_originale)');

select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'prep_note, quanto_basta
  )
  select v_nuova, ingredient_id, component_recipe_id, quantity, quantita_lorda, unit,
         prep_note, quanto_basta',
  'prep_note, quanto_basta, testo_originale, dose_origine, da_provare, dose_originale
  )
  select v_nuova, ingredient_id, component_recipe_id, quantity, quantita_lorda, unit,
         prep_note, quanto_basta, testo_originale, dose_origine, da_provare, dose_originale');
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'nota, testo_originale, quanto_basta)
  select v_nuova, posizione, nome, quantita, unita, nota, testo_originale, quanto_basta',
  'nota, testo_originale, quanto_basta, dose_origine, da_provare, dose_originale)
  select v_nuova, posizione, nome, quantita, unita, nota, testo_originale, quanto_basta, dose_origine, da_provare, dose_originale');
-- La copia tiene gli allergeni dell'archivio, ma da riconfermare.
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'yield_unit, prezzo_al_pezzo',
  'yield_unit, prezzo_al_pezzo, allergeni_archivio, allergeni_archivio_origine');
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'v_orig.prezzo_al_pezzo',
  'v_orig.prezzo_al_pezzo, v_orig.allergeni_archivio,
    case when v_orig.allergeni_archivio is null then null else ''proposti'' end');

-- ---- la vista che legge anche lo staff (colonne aggiunte in fondo) ---------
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
    ri.quanto_basta,
    ri.dose_origine,
    ri.da_provare,
    ri.dose_originale
   from ((recipe_ingredients ri
     left join ingredients i on ((i.id = ri.ingredient_id)))
     left join recipes comp on ((comp.id = ri.component_recipe_id)));

-- ---- la verifica, su roba propria e annullata -----------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_ing      uuid;
  v_ricetta  uuid;
  v_riga     uuid;
  v_copia    jsonb;
  t          text;
begin
  foreach t in array array['recipe_ingredients', 'ricetta_ingredienti_da_collegare', 'bozze_ricetta_ingredienti'] loop
    if not has_column_privilege('authenticated', 'public.' || t, 'dose_origine', 'UPDATE')
       or not has_column_privilege('authenticated', 'public.' || t, 'da_provare', 'UPDATE')
       or not has_column_privilege('authenticated', 'public.' || t, 'dose_originale', 'UPDATE') then
      raise exception 'VERIFICA (0): il segno della dose di % non si puo'' scrivere', t;
    end if;
  end loop;

  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;
  select id into v_ing from ingredients where alimentare limit 1;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category, recipe_type, portions_yield, allergeni_archivio, allergeni_archivio_origine)
    values ('ZZ verifica dose', 'primo', 'piatto_finito', 2, array['latte']::allergen[], 'confermati')
    returning id into v_ricetta;
    insert into ricetta_ingredienti_da_collegare
      (recipe_id, nome, quantita, unita, testo_originale, dose_origine, da_provare, dose_originale)
    values (v_ricetta, 'ZZ amido', 68, 'g', 'ZZ 2 cucchiai di amido', 'convertito', true, '2 cucchiai')
    returning id into v_riga;

    v_copia := duplica_ricetta(v_ricetta, 'ZZ verifica dose - copia');
    if not exists (select 1 from ricetta_ingredienti_da_collegare
                    where recipe_id = (v_copia ->> 'id')::uuid and dose_origine = 'convertito'
                      and da_provare and dose_originale = '2 cucchiai') then
      raise exception 'VERIFICA (1): la copia ha perso il segno della dose.'; end if;
    if not exists (select 1 from recipes where id = (v_copia ->> 'id')::uuid
                    and allergeni_archivio::text[] = array['latte'] and allergeni_archivio_origine = 'proposti') then
      raise exception 'VERIFICA (2): la copia non ha gli allergeni da riconfermare.'; end if;

    if v_ing is not null then
      perform collega_ingrediente_ricetta(v_riga, v_ing);
      if not exists (select 1 from recipe_ingredients_display d join recipe_ingredients ri on ri.id = d.recipe_ingredient_id
                      where d.recipe_id = v_ricetta and d.dose_origine = 'convertito' and d.da_provare
                        and d.dose_originale = '2 cucchiai' and ri.testo_originale = 'ZZ 2 cucchiai di amido') then
        raise exception 'VERIFICA (3): collegando si perde il segno della dose.'; end if;
    end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del segno della dose');
  raise notice 'Fatto: ogni dose ha il suo segno, e non si perde per strada.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261228000001', 'il_segno_della_dose')
on conflict (version) do nothing;
