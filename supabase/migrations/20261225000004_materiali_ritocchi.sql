-- MATERIALE RITIRATO: ritocchi dopo l'esame ECC (25/12/2026).
--
-- 1. Una voce archiviata DOPO che ci si è segnato del materiale non blocca
--    più la correzione, finché non la si cambia.
-- 2. «NaN» non è un valore.
-- 3. Un promemoria con materiale non si ignora (lo diceva solo la schermata).

alter table materiali_ritirati drop constraint if exists materiali_ritirati_importo_positivo;
alter table materiali_ritirati add constraint materiali_ritirati_importo_positivo
  check (importo_ivato is null or (importo_ivato > 0 and importo_ivato <> 'NaN'));
comment on constraint materiali_ritirati_importo_positivo on materiali_ritirati is
  'Il valore del materiale è un numero maggiore di zero; se non lo sai lascialo vuoto.';

create or replace function registra_materiale_ritirato(
  p_promemoria uuid, p_data date, p_descrizione text, p_importo numeric, p_voce uuid)
returns uuid
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $fn$
declare
  v_id uuid;
begin
  if not is_titolare() then
    raise exception 'Segnare del materiale ritirato è riservato al titolare.';
  end if;
  perform 1 from da_sistemare where id = p_promemoria for update;
  if not found then
    raise exception 'Questo promemoria non c''è più: ricarica la pagina.';
  end if;
  if p_data is null then
    raise exception 'Scrivi quando è stato ritirato il materiale.';
  end if;
  if p_voce is not null
     and not exists (select 1 from piano_voci where id = p_voce and archiviata_il is null)
     and not exists (select 1 from materiali_ritirati
                      where da_sistemare_id = p_promemoria and piano_voce_id = p_voce) then
    raise exception 'Quella voce del piano non c''è più: ricarica la pagina e scegline un''altra.';
  end if;

  insert into materiali_ritirati (da_sistemare_id, data, descrizione, importo_ivato, piano_voce_id)
  values (p_promemoria, p_data, btrim(coalesce(p_descrizione, '')), round(p_importo, 2), p_voce)
  on conflict (da_sistemare_id) do update
    set data = excluded.data, descrizione = excluded.descrizione,
        importo_ivato = excluded.importo_ivato, piano_voce_id = excluded.piano_voce_id
  returning id into v_id;

  update da_sistemare
     set stato = 'sistemata', chiusa_il = coalesce(chiusa_il, now())
   where id = p_promemoria;
  return v_id;
end $fn$;

create or replace function segna_da_sistemare(p_id uuid, p_stato text)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $fn$
begin
  if not is_titolare() then
    raise exception 'Chiudere un promemoria «Da sistemare» è riservato al titolare.';
  end if;
  if p_stato is null or p_stato not in ('aperta', 'sistemata', 'ignorata') then
    raise exception 'Un promemoria si può segnare fatto, ignorato oppure riaperto.';
  end if;
  if p_stato = 'ignorata' and exists (select 1 from materiali_ritirati where da_sistemare_id = p_id) then
    raise exception 'Questo promemoria ha del materiale segnato: non si ignora. Togli prima il materiale.';
  end if;
  -- La data di chiusura resta quella della prima chiusura.
  update da_sistemare
     set stato = p_stato,
         chiusa_il = case when p_stato = 'aperta' then null else coalesce(chiusa_il, now()) end
   where id = p_id;
  if not found then
    raise exception 'Questo promemoria non c''è più: ricarica la pagina.';
  end if;
end $fn$;

-- ---------------------------------------------------------------------
-- VERIFICA — si prova e si annulla
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_prom     uuid;
  v_voce     uuid;
  v_respinto boolean;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  if v_titolare is null then
    raise exception 'VERIFICA: serve un titolare in user_roles.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    insert into piano_voci (gruppo, descrizione, importo_ivato)
    values ('C', 'ZZ verifica voce', 1000) returning id into v_voce;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);

    v_prom := annota_da_sistemare(gen_random_uuid(), 'ZZ verifica - voce', false);
    perform registra_materiale_ritirato(v_prom, current_date, 'ZZ', 10, v_voce);

    perform set_config('role', 'none', true);
    update piano_voci set archiviata_il = now() where id = v_voce;
    perform set_config('role', 'authenticated', true);
    -- Con la stessa voce si corregge ancora.
    perform registra_materiale_ritirato(v_prom, current_date, 'ZZ corretto', 20, v_voce);

    v_respinto := false;
    begin
      perform registra_materiale_ritirato(v_prom, current_date, 'ZZ', 'NaN', v_voce);
    exception when check_violation then v_respinto := true;
    end;
    if not v_respinto then raise exception 'VERIFICA: «NaN» è passato come valore.'; end if;

    v_respinto := false;
    begin
      perform segna_da_sistemare(v_prom, 'ignorata');
    exception when others then v_respinto := sqlerrm like '%non si ignora%';
    end;
    if not v_respinto then raise exception 'VERIFICA: ignorato un promemoria con materiale.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica dei ritocchi al materiale');
end $verifica$;

insert into applied_migrations (version, name)
values ('20261225000004', 'materiali_ritocchi')
on conflict (version) do nothing;
