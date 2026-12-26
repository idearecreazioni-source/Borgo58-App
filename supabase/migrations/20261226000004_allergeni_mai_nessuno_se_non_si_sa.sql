-- Gli allergeni non risultano «nessuno» quando ci sono ingredienti scritti a parole (26/12/2026).
--
-- `v_recipe_allergens` contava solo le righe collegate al magazzino: una ricetta con ingredienti ancora da collegare
-- non aveva riga, e il personale e MEMO leggevano «Nessuno» e «non contiene glutine». Ora, per quella ricetta e per
-- ogni piatto che la contiene: valgono anche gli allergeni d'archivio, e finché non sono «confermati» l'elenco è
-- DA VERIFICARE. La regola sta nella vista, così vale per tutti quelli che la leggono.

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
  -- i prodotti collegati, come prima
  select n.root_recipe_id,
         i.allergens as contiene,
         array(select t from unnest(i.allergeni_tracce) t where not (t = any (i.allergens))) as tracce,
         coalesce(i.origine_allergeni, 'mai_guardati') <> all (array['confermati', 'etichetta', 'stimati']) as da_verificare,
         i.name as nome
    from nodi n
    join recipe_ingredients ri on ri.recipe_id = n.recipe_id
    join ingredients i on i.id = ri.ingredient_id
  union all
  -- le ricette con ingredienti ancora scritti a parole
  select n.root_recipe_id,
         rc.allergeni_archivio,
         '{}'::allergen[],
         rc.allergeni_archivio is null or rc.allergeni_archivio_origine is distinct from 'confermati',
         'ingredienti scritti a parole di «' || rc.name || '»'
    from nodi n
    join recipes rc on rc.id = n.recipe_id
   where exists (select 1 from ricetta_ingredienti_da_collegare d where d.recipe_id = rc.id)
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

comment on view v_recipe_allergens is
  'Gli allergeni di un piatto, risalendo le preparazioni. Con ingredienti ancora scritti a parole valgono anche gli allergeni d''archivio e, finché non sono confermati, `allergeni_da_verificare` è vero: mai «nessuno» quando non si sa.';

do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_ric      uuid;
  v_piatto   uuid;
  v_r        record;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into recipes (name, category, recipe_type, yield_quantity, yield_unit) values ('ZZ verifica a parole', 'primo', 'preparazione', 1, 'pz') returning id into v_ric;
    -- Il piatto la usa PRIMA che abbia righe a parole (dopo, la guardia delle preparazioni lo rifiuta).
    insert into recipes (name, category) values ('ZZ verifica piatto', 'primo') returning id into v_piatto;
    insert into recipe_ingredients (recipe_id, component_recipe_id, quantity, unit) values (v_piatto, v_ric, 1, 'pz');
    insert into ricetta_ingredienti_da_collegare (recipe_id, nome, posizione) values (v_ric, 'ZZ farina', 0);

    select * into v_r from v_recipe_allergens where recipe_id = v_ric;
    if not found or not v_r.allergeni_da_verificare then
      raise exception 'VERIFICA (1): senza allergeni indicati la ricetta risulta «nessuno».'; end if;

    update recipes set allergeni_archivio = array['glutine']::allergen[], allergeni_archivio_origine = 'proposti' where id = v_ric;
    select * into v_r from v_recipe_allergens where recipe_id = v_ric;
    if not ('glutine' = any (v_r.allergens)) or not v_r.allergeni_da_verificare then
      raise exception 'VERIFICA (2): gli allergeni proposti non si vedono o risultano confermati.'; end if;

    select * into v_r from v_recipe_allergens where recipe_id = v_piatto;
    if not found or not ('glutine' = any (v_r.allergens)) or not v_r.allergeni_da_verificare then
      raise exception 'VERIFICA (3): il piatto che la contiene non eredita il dubbio.'; end if;

    update recipes set allergeni_archivio_origine = 'confermati' where id = v_ric;
    select * into v_r from v_recipe_allergens where recipe_id = v_ric;
    if v_r.allergeni_da_verificare then
      raise exception 'VERIFICA (4): un elenco confermato risulta ancora da verificare.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica degli allergeni d''archivio');
  raise notice 'Fatto: con ingredienti scritti a parole gli allergeni non risultano più «nessuno».';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000004', 'allergeni_mai_nessuno_se_non_si_sa')
on conflict (version) do nothing;
