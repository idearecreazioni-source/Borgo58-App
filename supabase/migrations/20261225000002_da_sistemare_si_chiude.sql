-- DA SISTEMARE, PR 2: CHIUDERE, RIAPRIRE, ELIMINARE (25/12/2026)
--
-- Un promemoria si segna «fatto» o «ignorato», si può riaprire, e solo se
-- chiuso si può eliminare (due gesti per perderlo, non uno). Niente di
-- tutto questo tocca i conti.

alter table da_sistemare add column if not exists chiusa_il timestamptz;

alter table da_sistemare drop constraint if exists da_sistemare_chiusura_coerente;
alter table da_sistemare add constraint da_sistemare_chiusura_coerente
  check ((stato = 'aperta') = (chiusa_il is null));
comment on constraint da_sistemare_chiusura_coerente on da_sistemare is
  'Un promemoria aperto non ha una data di chiusura; uno sistemato o ignorato ce l''ha.';

create index if not exists idx_da_sistemare_chiuse on da_sistemare (chiusa_il desc) where stato <> 'aperta';

update perimetro_registro
   set ragione = 'Un promemoria, non contabilità: non muove nessun conto, e si elimina solo dopo averlo chiuso. Quando genera un dato vero, quello vive nella sua tabella con la sua traccia. Fuori dal 25/12/2026.'
 where tabella = 'da_sistemare';

-- ---------------------------------------------------------------------
-- SALVARE: un promemoria già chiuso non si riscrive e non si finge salvato
-- ---------------------------------------------------------------------
create or replace function annota_da_sistemare(p_chiave uuid, p_testo text, p_ha_foto boolean)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_testo text := nullif(btrim(coalesce(p_testo, '')), '');
  v_foto  text;
  v_id    uuid;
begin
  if not is_titolare() then
    raise exception 'Salvare un promemoria «Da sistemare» è riservato al titolare.';
  end if;
  if p_chiave is null then
    raise exception 'Manca il segno del promemoria: ricarica la pagina e riprova.';
  end if;
  if coalesce(p_ha_foto, false) then
    v_foto := 'da-sistemare/' || p_chiave::text || '.jpg';
  end if;

  insert into da_sistemare (chiave, testo, foto_path)
  values (p_chiave, v_testo, v_foto)
  on conflict (chiave) do update
    set testo = excluded.testo, foto_path = excluded.foto_path
    where da_sistemare.stato = 'aperta'
  returning id into v_id;

  if v_id is null then
    raise exception 'Questo promemoria era già stato salvato e poi chiuso: non l''ho riscritto. Ricarica la pagina.';
  end if;
  return v_id;
end $fn$;

revoke all on function annota_da_sistemare(uuid, text, boolean) from public, anon, authenticated;
grant execute on function annota_da_sistemare(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- CHIUDERE E RIAPRIRE
-- ---------------------------------------------------------------------
create or replace function segna_da_sistemare(p_id uuid, p_stato text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if not is_titolare() then
    raise exception 'Chiudere un promemoria «Da sistemare» è riservato al titolare.';
  end if;
  if p_stato is null or p_stato not in ('aperta', 'sistemata', 'ignorata') then
    raise exception 'Un promemoria si può segnare fatto, ignorato oppure riaperto.';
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

revoke all on function segna_da_sistemare(uuid, text) from public, anon, authenticated;
grant execute on function segna_da_sistemare(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- ELIMINARE (solo un promemoria chiuso). Restituisce il file da togliere.
-- ---------------------------------------------------------------------
create or replace function elimina_da_sistemare(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_stato text;
  v_foto  text;
begin
  if not is_titolare() then
    raise exception 'Eliminare un promemoria «Da sistemare» è riservato al titolare.';
  end if;
  select stato, foto_path into v_stato, v_foto from da_sistemare where id = p_id for update;
  if not found then
    raise exception 'Questo promemoria non c''è più: ricarica la pagina.';
  end if;
  if v_stato = 'aperta' then
    raise exception 'Un promemoria aperto non si elimina: prima segnalo fatto o ignoralo.';
  end if;
  delete from da_sistemare where id = p_id;
  return v_foto;
end $fn$;

revoke all on function elimina_da_sistemare(uuid) from public, anon, authenticated;
grant execute on function elimina_da_sistemare(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- VERIFICA — si prova e si annulla
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_staff    uuid;
  v_chiave   uuid := gen_random_uuid();
  v_id       uuid;
  v_percorso text;
  v_n        integer;
  v_movimenti integer;
  v_respinto boolean;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role = 'staff' limit 1;
  if v_titolare is null or v_staff is null then
    raise exception 'VERIFICA: servono un titolare e uno staff in user_roles.';
  end if;
  if has_function_privilege('anon', 'segna_da_sistemare(uuid,text)', 'execute')
     or has_function_privilege('anon', 'elimina_da_sistemare(uuid)', 'execute')
     or has_table_privilege('authenticated', 'da_sistemare', 'update')
     or has_table_privilege('authenticated', 'da_sistemare', 'delete') then
    raise exception 'VERIFICA: «da sistemare» è più aperta di quanto deve.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    select count(*) into v_movimenti from cash_movements;

    -- Con il ruolo vero del browser, così la riservatezza si esercita.
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);

    v_id := annota_da_sistemare(v_chiave, 'ZZ verifica - da chiudere', true);
    select count(*) into v_n from da_sistemare where id = v_id;
    if v_n <> 1 then raise exception 'VERIFICA: il titolare non rilegge il suo promemoria.'; end if;

    -- 1. Aperto non si elimina.
    v_respinto := false;
    begin
      perform elimina_da_sistemare(v_id);
    exception when others then v_respinto := sqlerrm like '%aperto non si elimina%';
    end;
    if not v_respinto then raise exception 'VERIFICA: un promemoria aperto è stato eliminato.'; end if;

    -- 2. Si chiude, e da chiuso non si riscrive.
    perform segna_da_sistemare(v_id, 'sistemata');
    select count(*) into v_n from da_sistemare where id = v_id and stato = 'sistemata' and chiusa_il is not null;
    if v_n <> 1 then raise exception 'VERIFICA: la chiusura non si è scritta.'; end if;
    v_respinto := false;
    begin
      perform annota_da_sistemare(v_chiave, 'ZZ verifica - sopra il chiuso', false);
    exception when others then v_respinto := sqlerrm like '%poi chiuso%';
    end;
    if not v_respinto then raise exception 'VERIFICA: un promemoria chiuso è stato riscritto.'; end if;

    -- 3. Si riapre.
    perform segna_da_sistemare(v_id, 'aperta');
    select count(*) into v_n from da_sistemare where id = v_id and stato = 'aperta' and chiusa_il is null;
    if v_n <> 1 then raise exception 'VERIFICA: il promemoria non si è riaperto.'; end if;

    -- 4. Stato inventato rifiutato.
    v_respinto := false;
    begin
      perform segna_da_sistemare(v_id, 'boh');
    exception when others then v_respinto := sqlerrm like '%fatto, ignorato%';
    end;
    if not v_respinto then raise exception 'VERIFICA: uno stato inventato è passato.'; end if;

    -- 5. Lo staff non vede, non chiude, non elimina.
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    select count(*) into v_n from da_sistemare;
    if v_n <> 0 then raise exception 'VERIFICA: lo staff vede i promemoria.'; end if;
    v_respinto := false;
    begin
      perform segna_da_sistemare(v_id, 'ignorata');
    exception when others then v_respinto := sqlerrm like '%riservato al titolare%';
    end;
    if not v_respinto then raise exception 'VERIFICA: lo staff ha chiuso un promemoria.'; end if;
    v_respinto := false;
    begin
      perform elimina_da_sistemare(v_id);
    exception when others then v_respinto := sqlerrm like '%riservato al titolare%';
    end;
    if not v_respinto then raise exception 'VERIFICA: lo staff ha eliminato un promemoria.'; end if;

    -- 6. Chiuso si elimina e dice quale file togliere.
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform segna_da_sistemare(v_id, 'ignorata');
    v_percorso := elimina_da_sistemare(v_id);
    select count(*) into v_n from da_sistemare where id = v_id;
    if v_n <> 0 or v_percorso is distinct from 'da-sistemare/' || v_chiave::text || '.jpg' then
      raise exception 'VERIFICA: l''eliminazione non torna (% righe, file %).', v_n, v_percorso;
    end if;

    perform set_config('role', 'none', true);
    select count(*) into v_n from cash_movements;
    if v_n <> v_movimenti then raise exception 'VERIFICA: un promemoria ha scritto in prima nota.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica di «da sistemare» che si chiude');

  raise notice 'Fatto: un promemoria si chiude, si riapre e si elimina solo da chiuso; lo staff non vede e non tocca. Provato e annullato: zero residui.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261225000002', 'da_sistemare_si_chiude')
on conflict (version) do nothing;
