-- DA SISTEMARE, PR 1: LA CATTURA DAL TELEFONO (25/12/2026)
--
-- Una foto e/o due righe, salvate come PROMEMORIA. Qui non si registra
-- niente: nessun importo, nessun movimento, nessun costo. MEMO le leggerà
-- più avanti, dal computer, quando Alessio apre la voce.
--
-- ⚠️ NON è «Da collocare» (spese_da_collocare): lì un appunto è sempre una
--    spesa; qui può essere una fattura, una scadenza, materiale ritirato a
--    nome dell'impresa o una cosa che non si sa ancora.

create table if not exists da_sistemare (
  id         uuid primary key default gen_random_uuid(),
  chiave     uuid not null,
  testo      text,
  foto_path  text,
  stato      text not null default 'aperta',
  creata_il  timestamptz not null default now(),
  creata_da  uuid references auth.users(id) on delete set null default auth.uid(),
  constraint da_sistemare_chiave_unica unique (chiave),
  constraint da_sistemare_stato_noto check (stato in ('aperta', 'sistemata', 'ignorata')),
  constraint da_sistemare_testo_corto check (testo is null or char_length(testo) <= 2000),
  constraint da_sistemare_foto_al_suo_posto
    check (foto_path is null or foto_path = 'da-sistemare/' || chiave::text || '.jpg'),
  constraint da_sistemare_ha_qualcosa
    check (nullif(btrim(coalesce(testo, '')), '') is not null or foto_path is not null)
);

comment on table da_sistemare is
  'Promemoria presi al volo dal telefono (foto e/o due righe). Non sono contabilità: non muovono saldi, costi né IVA.';
comment on column da_sistemare.chiave is
  'Generata dalla schermata una volta per promemoria e ripassata a ogni «Riprova»: la stessa chiave non scrive due righe.';

comment on constraint da_sistemare_chiave_unica on da_sistemare is
  'Questo promemoria è già stato salvato: riapri la pagina per vederlo.';
comment on constraint da_sistemare_stato_noto on da_sistemare is
  'Un promemoria è aperto, sistemato oppure ignorato: non ci sono altri stati.';
comment on constraint da_sistemare_testo_corto on da_sistemare is
  'Il testo del promemoria è troppo lungo: al massimo 2000 caratteri.';
comment on constraint da_sistemare_foto_al_suo_posto on da_sistemare is
  'La foto di un promemoria sta nella sua cartella, con il nome del promemoria: rifai il salvataggio dalla schermata «Da sistemare».';
comment on constraint da_sistemare_ha_qualcosa on da_sistemare is
  'Un promemoria deve avere almeno qualcosa: una foto oppure due righe.';
comment on constraint da_sistemare_creata_da_fkey on da_sistemare is
  'Chi salva un promemoria deve essere un utente del gestionale.';

create index if not exists idx_da_sistemare_aperte on da_sistemare (creata_il desc) where stato = 'aperta';

alter table da_sistemare enable row level security;
drop policy if exists da_sistemare_titolare on da_sistemare;
create policy da_sistemare_titolare on da_sistemare
  for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));

-- Dal browser si legge e basta: si scrive solo dalla funzione qui sotto.
revoke all on da_sistemare from public, anon, authenticated;
grant select on da_sistemare to authenticated;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('da_sistemare', false,
   'Un promemoria, non contabilità: non si cancella dall''app e non muove nessun conto. Quando genera un dato vero, quello vive nella sua tabella con la sua traccia. Fuori dal 25/12/2026.')
on conflict (tabella) do nothing;

-- ---------------------------------------------------------------------
-- SALVARE UN PROMEMORIA
-- ---------------------------------------------------------------------
-- La foto si indica con un sì/no: il percorso lo compone il database dalla
-- chiave, così non si può far puntare un promemoria al file di un altro.
-- Stessa chiave di nuovo (rete caduta, «Riprova»): una riga sola, con
-- l'ultimo testo scritto, finché il promemoria è aperto.
create or replace function annota_da_sistemare(p_chiave uuid, p_testo text, p_ha_foto boolean)
returns uuid
language plpgsql
security definer
set search_path = public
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
    select id into v_id from da_sistemare where chiave = p_chiave;
  end if;
  return v_id;
end $fn$;

revoke all on function annota_da_sistemare(uuid, text, boolean) from public, anon, authenticated;
grant execute on function annota_da_sistemare(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- VERIFICA — si prova e si annulla
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_staff    uuid;
  v_chiave   uuid := gen_random_uuid();
  v_a        uuid;
  v_b        uuid;
  v_n        integer;
  v_movimenti integer;
  v_respinto boolean;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role = 'staff' limit 1;
  if v_titolare is null or v_staff is null then
    raise exception 'VERIFICA: servono un titolare e uno staff in user_roles.';
  end if;
  if has_function_privilege('anon', 'annota_da_sistemare(uuid,text,boolean)', 'execute')
     or has_table_privilege('anon', 'da_sistemare', 'select')
     or has_table_privilege('authenticated', 'da_sistemare', 'insert')
     or has_table_privilege('authenticated', 'da_sistemare', 'update')
     or has_table_privilege('authenticated', 'da_sistemare', 'delete') then
    raise exception 'VERIFICA: «da sistemare» è più aperta di quanto deve.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    select count(*) into v_movimenti from cash_movements;

    -- 1. La stessa chiave due volte: una riga sola, con l'ultimo testo.
    v_a := annota_da_sistemare(v_chiave, 'ZZ verifica - primo', false);
    v_b := annota_da_sistemare(v_chiave, 'ZZ verifica - corretto', false);
    select count(*) into v_n from da_sistemare where chiave = v_chiave and testo = 'ZZ verifica - corretto';
    if v_a is distinct from v_b or v_n is distinct from 1 then
      raise exception 'VERIFICA: la stessa chiave ha scritto % righe (% / %).', v_n, v_a, v_b;
    end if;

    -- 2. Solo foto va bene, e il percorso lo decide il database.
    v_b := gen_random_uuid();
    perform annota_da_sistemare(v_b, null, true);
    select count(*) into v_n from da_sistemare
     where chiave = v_b and foto_path = 'da-sistemare/' || v_b::text || '.jpg';
    if v_n <> 1 then raise exception 'VERIFICA: il promemoria con la sola foto non si è salvato.'; end if;

    -- 3. Né foto né testo: rifiutato.
    v_respinto := false;
    begin
      perform annota_da_sistemare(gen_random_uuid(), '   ', false);
    exception when check_violation then v_respinto := true;
    end;
    if not v_respinto then raise exception 'VERIFICA: un promemoria vuoto è passato.'; end if;

    -- 4. Un promemoria chiuso non si riscrive.
    update da_sistemare set stato = 'ignorata' where chiave = v_chiave;
    perform annota_da_sistemare(v_chiave, 'ZZ verifica - dopo la chiusura', false);
    select count(*) into v_n from da_sistemare where chiave = v_chiave and testo = 'ZZ verifica - corretto';
    if v_n <> 1 then raise exception 'VERIFICA: un promemoria chiuso è stato riscritto.'; end if;

    -- 5. I conti non si muovono.
    select count(*) into v_n from cash_movements;
    if v_n <> v_movimenti then raise exception 'VERIFICA: un promemoria ha scritto in prima nota.'; end if;

    -- 6. Lo staff è respinto.
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    v_respinto := false;
    begin
      perform annota_da_sistemare(gen_random_uuid(), 'ZZ verifica - staff', false);
    exception when others then v_respinto := sqlerrm like '%riservato al titolare%';
    end;
    if not v_respinto then raise exception 'VERIFICA: lo staff ha salvato un promemoria.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica di «da sistemare»');

  raise notice 'Fatto: un promemoria si salva una volta sola, non muove i conti, lo staff è respinto. Provato e annullato: zero residui.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261225000001', 'da_sistemare')
on conflict (version) do nothing;
