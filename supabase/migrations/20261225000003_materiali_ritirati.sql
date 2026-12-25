-- DA SISTEMARE, PR 4: IL MATERIALE RITIRATO E NON PAGATO (25/12/2026)
--
-- Alessio ritira materiale a nome dell'impresa, che fatturerà tutto dopo
-- l'apertura. Quel materiale non l'ha pagato nessuno: NON è una spesa, né
-- un'uscita di cassa, né un costo. È una riga di memoria, che si somma
-- sulla voce del piano («ritirato finora X su Y»). L'unico costo sarà la
-- fattura finale (il confronto arriva con la PR 5).

create table if not exists materiali_ritirati (
  id              uuid primary key default gen_random_uuid(),
  da_sistemare_id uuid,
  data            date not null,
  descrizione     text not null,
  importo_ivato   numeric(12,2),
  piano_voce_id   uuid,
  creato_il       timestamptz not null default now(),
  creato_da       uuid references auth.users(id) on delete set null default auth.uid(),
  constraint materiali_ritirati_da_sistemare_fkey
    foreign key (da_sistemare_id) references da_sistemare(id) on delete restrict,
  constraint materiali_ritirati_voce_fkey
    foreign key (piano_voce_id) references piano_voci(id) on delete restrict,
  constraint materiali_ritirati_un_promemoria unique (da_sistemare_id),
  constraint materiali_ritirati_con_nome
    check (btrim(descrizione) <> '' and char_length(descrizione) <= 500),
  constraint materiali_ritirati_importo_positivo
    check (importo_ivato is null or importo_ivato > 0)
);

comment on table materiali_ritirati is
  'Materiale ritirato a nome dell''impresa e non ancora pagato. Non è contabilità: non muove cassa, costi né IVA. Il costo nasce solo con la fattura finale.';
comment on column materiali_ritirati.importo_ivato is
  'Quanto vale, IVA compresa, se si sa. Vuoto quando sul buono non c''è.';
comment on constraint materiali_ritirati_da_sistemare_fkey on materiali_ritirati is
  'Da questo promemoria è nato del materiale ritirato (la foto è la sua prova): togli prima il materiale.';
comment on constraint materiali_ritirati_voce_fkey on materiali_ritirati is
  'Su questa voce del piano c''è del materiale ritirato: non si può togliere. Archiviala, oppure sposta prima il materiale.';
comment on constraint materiali_ritirati_un_promemoria on materiali_ritirati is
  'Da questo promemoria il materiale è già stato segnato: riapri la pagina per vederlo.';
comment on constraint materiali_ritirati_con_nome on materiali_ritirati is
  'Scrivi che materiale è, in al massimo 500 caratteri.';
comment on constraint materiali_ritirati_importo_positivo on materiali_ritirati is
  'Il valore del materiale è un numero maggiore di zero; se non lo sai lascialo vuoto.';
comment on constraint materiali_ritirati_creato_da_fkey on materiali_ritirati is
  'Chi segna del materiale deve essere un utente del gestionale.';

create index if not exists idx_materiali_ritirati_voce on materiali_ritirati (piano_voce_id);

alter table materiali_ritirati enable row level security;
drop policy if exists materiali_ritirati_titolare on materiali_ritirati;
create policy materiali_ritirati_titolare on materiali_ritirati
  for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));

revoke all on materiali_ritirati from public, anon, authenticated;
grant select on materiali_ritirati to authenticated;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('materiali_ritirati', false,
   'Memoria di materiale non ancora pagato: non muove cassa, costi né IVA. Il dato contabile sarà la fattura finale, con la sua traccia. Fuori dal 25/12/2026.')
on conflict (tabella) do nothing;

-- ---------------------------------------------------------------------
-- SEGNARE (o correggere) il materiale di un promemoria, che si chiude
-- ---------------------------------------------------------------------
create or replace function registra_materiale_ritirato(
  p_promemoria uuid, p_data date, p_descrizione text, p_importo numeric, p_voce uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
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
     and not exists (select 1 from piano_voci where id = p_voce and archiviata_il is null) then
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

revoke all on function registra_materiale_ritirato(uuid, date, text, numeric, uuid) from public, anon, authenticated;
grant execute on function registra_materiale_ritirato(uuid, date, text, numeric, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- TOGLIERE (segnato per sbaglio): il promemoria torna fra le aperte
-- ---------------------------------------------------------------------
create or replace function togli_materiale_ritirato(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_promemoria uuid;
begin
  if not is_titolare() then
    raise exception 'Togliere del materiale ritirato è riservato al titolare.';
  end if;
  delete from materiali_ritirati where id = p_id returning da_sistemare_id into v_promemoria;
  if not found then
    raise exception 'Questo materiale non c''è più: ricarica la pagina.';
  end if;
  update da_sistemare set stato = 'aperta', chiusa_il = null where id = v_promemoria;
end $fn$;

revoke all on function togli_materiale_ritirato(uuid) from public, anon, authenticated;
grant execute on function togli_materiale_ritirato(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- VERIFICA — si prova e si annulla
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_staff    uuid;
  v_prom     uuid;
  v_id       uuid;
  v_id2      uuid;
  v_n        integer;
  v_movimenti integer;
  v_respinto boolean;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role = 'staff' limit 1;
  if v_titolare is null or v_staff is null then
    raise exception 'VERIFICA: servono un titolare e uno staff in user_roles.';
  end if;
  if has_function_privilege('anon', 'registra_materiale_ritirato(uuid,date,text,numeric,uuid)', 'execute')
     or has_function_privilege('anon', 'togli_materiale_ritirato(uuid)', 'execute')
     or has_table_privilege('anon', 'materiali_ritirati', 'select')
     or has_table_privilege('authenticated', 'materiali_ritirati', 'insert')
     or has_table_privilege('authenticated', 'materiali_ritirati', 'update')
     or has_table_privilege('authenticated', 'materiali_ritirati', 'delete') then
    raise exception 'VERIFICA: il materiale ritirato è più aperto di quanto deve.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    select count(*) into v_movimenti from cash_movements;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);

    v_prom := annota_da_sistemare(gen_random_uuid(), 'ZZ verifica - cemento', false);

    -- 1. Si segna, il promemoria si chiude; di nuovo = correzione, non doppione.
    v_id := registra_materiale_ritirato(v_prom, current_date, 'ZZ cemento', 100, null);
    v_id2 := registra_materiale_ritirato(v_prom, current_date, 'ZZ cemento', 120, null);
    select count(*) into v_n from materiali_ritirati where da_sistemare_id = v_prom and importo_ivato = 120;
    if v_id is distinct from v_id2 or v_n <> 1 then
      raise exception 'VERIFICA: il materiale si è raddoppiato o non si è corretto.';
    end if;
    select count(*) into v_n from da_sistemare where id = v_prom and stato = 'sistemata';
    if v_n <> 1 then raise exception 'VERIFICA: il promemoria non si è chiuso.'; end if;

    -- 2. Il promemoria con materiale non si elimina.
    v_respinto := false;
    begin
      perform elimina_da_sistemare(v_prom);
    exception when foreign_key_violation then v_respinto := true;
    end;
    if not v_respinto then raise exception 'VERIFICA: eliminato un promemoria con materiale.'; end if;

    -- 3. Importo negativo e nome vuoto rifiutati.
    v_respinto := false;
    begin
      perform registra_materiale_ritirato(v_prom, current_date, 'ZZ', -1, null);
    exception when check_violation then v_respinto := true;
    end;
    if not v_respinto then raise exception 'VERIFICA: un valore negativo è passato.'; end if;
    v_respinto := false;
    begin
      perform registra_materiale_ritirato(v_prom, current_date, '  ', 1, null);
    exception when check_violation then v_respinto := true;
    end;
    if not v_respinto then raise exception 'VERIFICA: un materiale senza nome è passato.'; end if;

    -- 4. Lo staff non vede e non tocca.
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    select count(*) into v_n from materiali_ritirati;
    if v_n <> 0 then raise exception 'VERIFICA: lo staff vede il materiale.'; end if;
    v_respinto := false;
    begin
      perform togli_materiale_ritirato(v_id);
    exception when others then v_respinto := sqlerrm like '%riservato al titolare%';
    end;
    if not v_respinto then raise exception 'VERIFICA: lo staff ha tolto del materiale.'; end if;

    -- 5. Togliendolo il promemoria torna aperto.
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform togli_materiale_ritirato(v_id);
    select count(*) into v_n from da_sistemare where id = v_prom and stato = 'aperta' and chiusa_il is null;
    if v_n <> 1 then raise exception 'VERIFICA: il promemoria non è tornato aperto.'; end if;

    -- 6. I conti non si sono mossi.
    perform set_config('role', 'none', true);
    select count(*) into v_n from cash_movements;
    if v_n <> v_movimenti then raise exception 'VERIFICA: il materiale ha scritto in prima nota.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del materiale ritirato');

  raise notice 'Fatto: il materiale ritirato si segna una volta, si corregge, si toglie, non muove i conti. Provato e annullato: zero residui.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261225000003', 'materiali_ritirati')
on conflict (version) do nothing;
