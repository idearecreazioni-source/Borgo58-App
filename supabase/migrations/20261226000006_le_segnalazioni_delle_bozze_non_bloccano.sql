-- Le segnalazioni delle bozze di ricetta sono «solo avviso» (26/12/2026, scelta di Alessio).
--
-- La ricetta si crea anche con segnalazioni aperte (anche con righe saltate dall'importazione). Restano i blocchi veri:
-- categoria, porzioni o resa, almeno un ingrediente, quantità e misura degli ingredienti collegati, fase e descrizione
-- dei passaggi. Perché nessuna quantità mancante passi inosservata, il testo originale della riga segue l'ingrediente
-- da collegare, anche nelle copie.

alter table ricetta_ingredienti_da_collegare add column if not exists testo_originale text;
comment on column ricetta_ingredienti_da_collegare.testo_originale is
  'La riga com''era scritta nella ricetta di partenza: si mostra quando quantità o misura mancano.';

do $sostituzione$
declare
  v_prima text;
  v_dopo  text;
begin
  v_prima := pg_get_functiondef('public.promuovi_bozza_ricetta(uuid, text, uuid)'::regprocedure);
  if v_prima not like '%v_riga.testo_originale%' then
    v_dopo := regexp_replace(v_prima, 'if cardinality\(v_bozza\.buchi_dichiarati\) > 0 then.*?end if;', '');
    v_dopo := replace(v_dopo, 'quantita, unita, nota)', 'quantita, unita, nota, testo_originale)');
    v_dopo := regexp_replace(v_dopo, '(nullif\(btrim\(v_riga\.unita\), ''''\), v_riga\.nota)\)', '\1, v_riga.testo_originale)');
    if v_dopo like '%segnalazioni ancora aperte%' or v_dopo not like '%v_riga.testo_originale)%'
       or v_dopo not like '%nota, testo_originale)%' then
      raise exception 'La funzione di promozione non ha la forma attesa: non la cambio a metà.';
    end if;
    execute v_dopo;
  end if;

  v_prima := pg_get_functiondef('public.duplica_ricetta(uuid, text)'::regprocedure);
  if v_prima not like '%testo_originale%' then
    v_dopo := replace(v_prima, 'posizione, nome, quantita, unita, nota', 'posizione, nome, quantita, unita, nota, testo_originale');
    if (length(v_dopo) - length(replace(v_dopo, 'testo_originale', ''))) / length('testo_originale') <> 2 then
      raise exception 'La funzione che copia una ricetta non ha la forma attesa.';
    end if;
    execute v_dopo;
  end if;
end $sostituzione$;

comment on function promuovi_bozza_ricetta(uuid, text, uuid) is
  'La conferma del titolare su una bozza: come ispirazione o come ricetta (ricetta, ingredienti e passaggi in una transazione). Le segnalazioni della bozza NON bloccano. Bloccano: categoria, porzioni o resa, almeno un ingrediente, quantità e misura degli ingredienti collegati, fase e descrizione dei passaggi. Un ingrediente non collegato entra fra quelli da collegare col suo testo originale. Solo titolare, attraverso il corridoio.';
comment on column bozze_ricetta.buchi_dichiarati is
  'Le segnalazioni di chi ha proposto la bozza: avvisi da leggere, non bloccano la creazione della ricetta.';

do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_bozza    uuid;
  v_vuota    uuid;
  v_r        jsonb;
  v_ric      uuid;
  v_copia    jsonb;
  v_n        integer;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then raise exception 'VERIFICA: serve un titolare in user_roles.'; end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    insert into bozze_ricetta (titolo, categoria, porzioni, buchi_dichiarati)
    values ('ZZ verifica avviso', 'primo', 2, array['1 righe fuori da ogni sezione, da rivedere']) returning id into v_bozza;
    insert into bozze_ricetta_ingredienti (bozza_id, posizione, nome, testo_originale)
    values (v_bozza, 1, 'ZZ farina', '- 4 cucchiai di ZZ farina');

    v_r := promuovi_bozza_ricetta(v_bozza, 'ricetta', gen_random_uuid());
    v_ric := (v_r->>'ricetta_id')::uuid;
    if v_ric is null then raise exception 'VERIFICA (1): la bozza con segnalazioni non è diventata ricetta.'; end if;
    select count(*) into v_n from ricetta_ingredienti_da_collegare
     where recipe_id = v_ric and testo_originale = '- 4 cucchiai di ZZ farina';
    if v_n <> 1 then raise exception 'VERIFICA (2): il testo originale non ha seguito l''ingrediente.'; end if;

    v_copia := duplica_ricetta(v_ric, 'ZZ verifica avviso copia');
    select count(*) into v_n from ricetta_ingredienti_da_collegare
     where recipe_id = (v_copia->>'id')::uuid and testo_originale is not null;
    if v_n <> 1 then raise exception 'VERIFICA (3): la copia ha perso il testo originale.'; end if;

    insert into bozze_ricetta (titolo, categoria, porzioni) values ('ZZ verifica vuota', 'primo', 2) returning id into v_vuota;
    begin
      perform promuovi_bozza_ricetta(v_vuota, 'ricetta', gen_random_uuid());
      raise exception 'VERIFICA (4): una bozza senza ingredienti è diventata ricetta.';
    exception when raise_exception then
      if sqlerrm not like '%nessun ingrediente%' then raise; end if;
    end;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica delle segnalazioni che non bloccano');
  raise notice 'Fatto: le segnalazioni non bloccano più, gli altri blocchi sì.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000006', 'le_segnalazioni_delle_bozze_non_bloccano')
on conflict (version) do nothing;
