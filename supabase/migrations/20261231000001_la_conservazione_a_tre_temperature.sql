-- 31/12/2026 — scheda ricetta, passo 2.
--
-- La conservazione a tre temperature (positivo, negativo, ambiente), per
-- preparazioni e piatti; nel piatto anche solo «si fa al momento».
-- Il testo già scritto in `conservazione` resta dov'è: non si divide da solo.

alter table recipes add column if not exists conservazione_gradi jsonb;

alter table recipes drop constraint if exists ricetta_conservazione_gradi_in_ordine;
alter table recipes add constraint ricetta_conservazione_gradi_in_ordine check (
  conservazione_gradi is null
  or (jsonb_typeof(conservazione_gradi) = 'object'
      and char_length(conservazione_gradi::text) <= 4000
      and (conservazione_gradi - array['positivo', 'negativo', 'ambiente', 'momento']) = '{}'::jsonb));
comment on constraint ricetta_conservazione_gradi_in_ordine on recipes is
  'La conservazione ha solo positivo, negativo, ambiente e «al momento», e si tiene breve.';

-- La copia porta anche la conservazione.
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
  'buste, peso_porzione_g', 'buste, peso_porzione_g, conservazione_gradi');
select pg_temp.sostituisci('public.duplica_ricetta(uuid, text)'::regprocedure,
  'v_orig.buste, v_orig.peso_porzione_g', 'v_orig.buste, v_orig.peso_porzione_g, v_orig.conservazione_gradi');

-- ---- la verifica, su roba propria e annullata -----------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_ricetta  uuid;
  v_copia    jsonb;
  v_respinta boolean := false;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category, recipe_type, portions_yield, conservazione_gradi)
    values ('ZZ verifica gradi', 'primo', 'piatto_finito', 2, '{"negativo":{"stato":"no","perche":"si separa"}}')
    returning id into v_ricetta;

    v_copia := duplica_ricetta(v_ricetta, 'ZZ verifica gradi - copia');
    if not exists (select 1 from recipes where id = (v_copia ->> 'id')::uuid
                    and conservazione_gradi -> 'negativo' ->> 'perche' = 'si separa') then
      raise exception 'VERIFICA (1): la copia ha perso la conservazione.'; end if;

    begin
      update recipes set conservazione_gradi = '{"altro":1}' where id = v_ricetta;
    exception when check_violation then
      v_respinta := true;
    end;
    if not v_respinta then raise exception 'VERIFICA (2): accettata una temperatura che non esiste.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della conservazione');
  raise notice 'Fatto: la conservazione a tre temperature, e la copia la porta.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000001', 'la_conservazione_a_tre_temperature')
on conflict (version) do nothing;
