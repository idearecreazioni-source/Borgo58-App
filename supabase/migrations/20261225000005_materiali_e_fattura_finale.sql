-- DA SISTEMARE, PR 5: IL MATERIALE E LA FATTURA FINALE (25/12/2026)
--
-- Quando l'impresa fattura, Alessio collega A MANO il materiale ritirato a
-- quella fattura e vede «ritirato X, fatturato Y». L'unico costo è la
-- fattura: il collegamento non scrive niente in cassa né sulle fatture.

alter table materiali_ritirati add column if not exists fattura_id uuid;

alter table materiali_ritirati drop constraint if exists materiali_ritirati_fattura_fkey;
alter table materiali_ritirati add constraint materiali_ritirati_fattura_fkey
  foreign key (fattura_id) references supplier_invoices(id) on delete restrict;
comment on constraint materiali_ritirati_fattura_fkey on materiali_ritirati is
  'A questa fattura è collegato del materiale ritirato: scollegalo prima, da «Da sistemare».';
comment on column materiali_ritirati.fattura_id is
  'La fattura finale che comprende questo materiale, collegata a mano. Vuoto finché non è fatturato.';

create index if not exists idx_materiali_ritirati_fattura on materiali_ritirati (fattura_id);

-- Collega (con la fattura) o scollega (senza) una o più righe di materiale.
create or replace function collega_materiali_a_fattura(p_materiali uuid[], p_fattura uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_quanti integer;
  v_presi  integer;
begin
  if not is_titolare() then
    raise exception 'Collegare il materiale a una fattura è riservato al titolare.';
  end if;
  select count(distinct x) into v_quanti from unnest(p_materiali) as x;
  if coalesce(v_quanti, 0) = 0 then
    raise exception 'Scegli almeno una riga di materiale.';
  end if;
  if p_fattura is not null and not exists (select 1 from supplier_invoices where id = p_fattura) then
    raise exception 'Quella fattura non c''è più: ricarica la pagina.';
  end if;

  perform 1 from materiali_ritirati where id = any(p_materiali) order by id for update;
  select count(*), count(*) filter (where p_fattura is not null and fattura_id is distinct from p_fattura and fattura_id is not null)
    into v_quanti, v_presi
    from materiali_ritirati where id = any(p_materiali);
  if v_quanti <> (select count(distinct x) from unnest(p_materiali) as x) then
    raise exception 'Una di queste righe di materiale non c''è più: ricarica la pagina.';
  end if;
  if v_presi > 0 then
    raise exception 'Una di queste righe è già collegata a un''altra fattura: scollegala prima.';
  end if;

  update materiali_ritirati set fattura_id = p_fattura where id = any(p_materiali);
end $fn$;

revoke all on function collega_materiali_a_fattura(uuid[], uuid) from public, anon, authenticated;
grant execute on function collega_materiali_a_fattura(uuid[], uuid) to authenticated;

-- ---------------------------------------------------------------------
-- VERIFICA — si prova e si annulla
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto      jsonb := foto_righe();
  v_titolare  uuid;
  v_staff     uuid;
  v_entita    uuid;
  v_fornitore uuid;
  v_fattura   uuid;
  v_altra     uuid;
  v_prom      uuid;
  v_mat       uuid;
  v_n         integer;
  v_movimenti integer;
  v_respinto  boolean;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role = 'staff' limit 1;
  select id into v_entita from entities limit 1;
  if v_titolare is null or v_staff is null or v_entita is null then
    raise exception 'VERIFICA: servono titolare, staff e una società.';
  end if;
  if has_function_privilege('anon', 'collega_materiali_a_fattura(uuid[],uuid)', 'execute') then
    raise exception 'VERIFICA: il collegamento è aperto ad anon.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    select count(*) into v_movimenti from cash_movements;
    insert into suppliers (entity_id, name) values (v_entita, 'ZZ verifica impresa') returning id into v_fornitore;
    insert into supplier_invoices (entity_id, supplier_id, invoice_date, amount)
    values (v_entita, v_fornitore, current_date, 500) returning id into v_fattura;
    insert into supplier_invoices (entity_id, supplier_id, invoice_date, amount)
    values (v_entita, v_fornitore, current_date, 600) returning id into v_altra;

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_prom := annota_da_sistemare(gen_random_uuid(), 'ZZ verifica - ferro', false);
    v_mat := registra_materiale_ritirato(v_prom, current_date, 'ZZ ferro', 450, null);

    perform collega_materiali_a_fattura(array[v_mat, v_mat], v_fattura);
    select count(*) into v_n from materiali_ritirati where id = v_mat and fattura_id = v_fattura;
    if v_n <> 1 then raise exception 'VERIFICA: il collegamento non si è scritto.'; end if;

    v_respinto := false;
    begin
      perform collega_materiali_a_fattura(array[v_mat], v_altra);
    exception when others then v_respinto := sqlerrm like '%già collegata%';
    end;
    if not v_respinto then raise exception 'VERIFICA: una riga è passata a un''altra fattura.'; end if;

    v_respinto := false;
    begin
      perform collega_materiali_a_fattura(array[gen_random_uuid()], v_fattura);
    exception when others then v_respinto := sqlerrm like '%non c''è più%';
    end;
    if not v_respinto then raise exception 'VERIFICA: collegata una riga che non esiste.'; end if;

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    v_respinto := false;
    begin
      perform collega_materiali_a_fattura(array[v_mat], null);
    exception when others then v_respinto := sqlerrm like '%riservato al titolare%';
    end;
    if not v_respinto then raise exception 'VERIFICA: lo staff ha scollegato del materiale.'; end if;

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    perform collega_materiali_a_fattura(array[v_mat], null);
    select count(*) into v_n from materiali_ritirati where id = v_mat and fattura_id is null;
    if v_n <> 1 then raise exception 'VERIFICA: non si scollega.'; end if;

    -- Una fattura con materiale collegato non si cancella di soppiatto.
    perform collega_materiali_a_fattura(array[v_mat], v_altra);
    perform set_config('role', 'none', true);
    v_respinto := false;
    begin
      delete from supplier_invoices where id = v_altra;
    exception when foreign_key_violation then v_respinto := true;
    end;
    if not v_respinto then raise exception 'VERIFICA: cancellata una fattura con materiale.'; end if;

    select count(*) into v_n from cash_movements;
    if v_n <> v_movimenti then raise exception 'VERIFICA: il collegamento ha scritto in prima nota.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica del materiale collegato alla fattura');
end $verifica$;

insert into applied_migrations (version, name)
values ('20261225000005', 'materiali_e_fattura_finale')
on conflict (version) do nothing;
