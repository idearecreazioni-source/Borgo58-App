-- Due casi in cui gli allergeni ignoti risultavano ancora «nessuno» (26/12/2026, dagli esami della correzione).
--
-- 1. Una ricetta (o preparazione) senza nessuna riga di ingredienti non aveva riga in `v_recipe_allergens`:
--    ora è DA VERIFICARE, salvo elenco d'archivio confermato.
-- 2. «confermati» restava anche dopo aver cambiato il nome di un ingrediente scritto a parole: ora torna «proposti».
--    Non per le righe nate insieme alla ricetta (promozione da bozza: `created_at` è di quella transazione).

create or replace view v_recipe_allergens as
with recursive nodi as (
  select r.id as root_recipe_id, r.id as recipe_id, 0 as depth
    from recipes r
  union all
  select n.root_recipe_id, ri.component_recipe_id, n.depth + 1
    from nodi n
    join recipe_ingredients ri on ri.recipe_id = n.recipe_id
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

create or replace function allergeni_archivio_da_riconfermare()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.nome is not distinct from old.nome then
    return new;
  end if;
  update recipes set allergeni_archivio_origine = 'proposti'
   where id = new.recipe_id and allergeni_archivio_origine = 'confermati' and created_at < now();
  return new;
end $$;
revoke all on function allergeni_archivio_da_riconfermare() from public, anon;

drop trigger if exists trg_allergeni_da_riconfermare on ricetta_ingredienti_da_collegare;
create trigger trg_allergeni_da_riconfermare
  after insert or update of nome on ricetta_ingredienti_da_collegare
  for each row execute function allergeni_archivio_da_riconfermare();

do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_ric      uuid;
  v_r        record;
  v_origine  text;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category) values ('ZZ verifica vuota', 'primo') returning id into v_ric;
    select * into v_r from v_recipe_allergens where recipe_id = v_ric;
    if not found or not v_r.allergeni_da_verificare then
      raise exception 'VERIFICA (1): una ricetta senza ingredienti risulta «nessuno».'; end if;

    update recipes set allergeni_archivio = array['latte']::allergen[], allergeni_archivio_origine = 'confermati',
                       created_at = now() - interval '1 day' where id = v_ric;
    select * into v_r from v_recipe_allergens where recipe_id = v_ric;
    if v_r.allergeni_da_verificare or not ('latte' = any (v_r.allergens)) then
      raise exception 'VERIFICA (2): l''elenco confermato non vale.'; end if;

    insert into ricetta_ingredienti_da_collegare (recipe_id, nome, posizione) values (v_ric, 'ZZ riso', 0);
    select allergeni_archivio_origine into v_origine from recipes where id = v_ric;
    if v_origine is distinct from 'proposti' then
      raise exception 'VERIFICA (3): dopo una riga nuova l''elenco resta confermato.'; end if;

    update recipes set allergeni_archivio_origine = 'confermati' where id = v_ric;
    update ricetta_ingredienti_da_collegare set nome = 'ZZ farina' where recipe_id = v_ric;
    select allergeni_archivio_origine into v_origine from recipes where id = v_ric;
    if v_origine is distinct from 'proposti' then
      raise exception 'VERIFICA (4): dopo un nome cambiato l''elenco resta confermato.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica degli allergeni senza ingredienti');
  raise notice 'Fatto: senza ingredienti gli allergeni sono da verificare, e una riga cambiata li fa riconfermare.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000005', 'allergeni_anche_senza_ingredienti')
on conflict (version) do nothing;
