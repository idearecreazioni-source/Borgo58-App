-- Le bozze di ricetta salvano tutti i campi della scheda (26/12/2026).
--
-- Le migrazioni 20261025000050 e 51 hanno aggiunto sette colonne a `bozze_ricetta` senza il permesso di modifica:
-- tipo, resa, tag, stagioni e allergeni non si salvavano («permission denied»). Le verifiche di allora giravano come
-- proprietario del database e non potevano vederlo: questa prova il salvataggio col ruolo del titolare.

grant update (tipo, resa_quantita, resa_unita, tags, stagioni, allergeni, allergeni_origine)
  on bozze_ricetta to authenticated;

do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_bozza    uuid;
  v_n        integer;
  c          text;
begin
  foreach c in array array['titolo','origine_tipo','origine_riferimento','sunto','categoria','porzioni','tipo',
                           'resa_quantita','resa_unita','tags','stagioni','allergeni','allergeni_origine'] loop
    if not has_column_privilege('authenticated', 'bozze_ricetta', c, 'update') then
      raise exception 'VERIFICA: il titolare non può salvare il campo % di una bozza.', c;
    end if;
  end loop;
  if has_column_privilege('authenticated', 'bozze_ricetta', 'promossa_il', 'update')
     or has_column_privilege('authenticated', 'bozze_ricetta', 'ricetta_id', 'update') then
    raise exception 'VERIFICA: i campi della promozione si scrivono dal browser.';
  end if;

  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    insert into bozze_ricetta (titolo) values ('ZZ verifica salvataggio') returning id into v_bozza;
    update bozze_ricetta
       set tipo = 'preparazione', resa_quantita = 2, resa_unita = 'kg', tags = array['zz'],
           stagioni = array[]::season_code[], allergeni = array['glutine']::allergen[], allergeni_origine = 'proposti'
     where id = v_bozza;
    get diagnostics v_n = row_count;
    if v_n <> 1 then raise exception 'VERIFICA: il titolare non ha salvato la sua bozza.'; end if;
    raise exception 'ZZ_ANNULLA';
  exception when others then
    perform set_config('role', 'none', true);
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del salvataggio delle bozze');
  raise notice 'Fatto: le bozze salvano tutti i campi, col ruolo del titolare.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000003', 'le_bozze_salvano_tutti_i_campi')
on conflict (version) do nothing;
