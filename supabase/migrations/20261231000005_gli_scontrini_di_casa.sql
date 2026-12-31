-- GLI SCONTRINI DELLA STANZA DI CASA (31/12/2026) — passo 3.
--
-- Uno scontrino fotografato resta in `casa_privata.scontrini` finché non lo si
-- registra: diventa allora una spesa di casa, in una transazione sola, e la foto
-- se ne va. Le foto stanno in un deposito suo, `casa-scontrini`, che si apre al
-- solo proprietario (quello `documents` è di ogni titolare).
--
-- Niente di `public` nomina questo schema: lo controlla
-- `tests/unita/la-stanza-di-casa.test.js`.

create table if not exists casa_privata.scontrini (
  id uuid primary key,
  foto_path text,
  importo numeric(12,2),
  data date,
  negozio text,
  cosa text,
  incertezza text,
  confermato_il timestamptz,
  movimento_id uuid references casa_privata.movimenti (id) on delete set null,
  creato_il timestamptz not null default now(),
  constraint casa_scontrino_importo check (importo is null or importo > 0)
);
comment on constraint casa_scontrino_importo on casa_privata.scontrini is 'L''importo di uno scontrino deve essere maggiore di zero.';
comment on column casa_privata.scontrini.confermato_il is
  'Quando è diventato una spesa. Vuoto = da confermare. Resta scritto anche se la spesa viene cancellata.';
create index if not exists casa_scontrini_movimento on casa_privata.scontrini (movimento_id);

alter table casa_privata.scontrini enable row level security;
revoke all on casa_privata.scontrini from public, anon, authenticated;
grant select, insert, update, delete on casa_privata.scontrini to authenticated;
grant all on casa_privata.scontrini to service_role;
drop policy if exists casa_scontrini_solo_io on casa_privata.scontrini;
create policy casa_scontrini_solo_io on casa_privata.scontrini
  for all to authenticated
  using ((select casa_privata.sono_io()))
  with check ((select casa_privata.sono_io()));

-- ---------------------------------------------------------------------
-- Registrare: spesa e segno sullo scontrino insieme, una volta sola
-- ---------------------------------------------------------------------
create or replace function casa_privata.registra_scontrino(
  p_id uuid,
  p_importo numeric,
  p_data date,
  p_categoria text,
  p_carta boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_scontrino casa_privata.scontrini%rowtype;
  v_spesa constant uuid := gen_random_uuid();
  v_nota text;
  v_riferimento text;
begin
  -- Il blocco sulla riga ferma il secondo tocco e il secondo apparecchio.
  select * into v_scontrino from casa_privata.scontrini
   where id = p_id and confermato_il is null
   for update;
  if not found then
    raise exception 'Questo scontrino è già stato registrato o tolto: controlla i conti.';
  end if;

  v_nota := nullif(concat_ws(' · ', nullif(btrim(v_scontrino.negozio), ''), nullif(btrim(v_scontrino.cosa), '')), '');
  v_riferimento := case when p_carta then 'cc:' || v_spesa end;

  insert into casa_privata.movimenti (id, direzione, importo, data, categoria, mezzo, nota, riferimento)
  values (v_spesa, 'uscita', p_importo, p_data, p_categoria, 'cassa', v_nota, v_riferimento);
  if p_carta then
    -- Con la carta del conto corrente gli stessi soldi entrano ed escono.
    insert into casa_privata.movimenti (direzione, importo, data, categoria, mezzo, nota, riferimento)
    values ('entrata', p_importo, p_data, 'Dal conto corrente', 'cassa', v_nota, v_riferimento);
  end if;

  update casa_privata.scontrini set confermato_il = now(), movimento_id = v_spesa where id = p_id;
  return v_spesa;
end $$;
revoke all on function casa_privata.registra_scontrino(uuid, numeric, date, text, boolean) from public, anon;
grant execute on function casa_privata.registra_scontrino(uuid, numeric, date, text, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Il deposito delle foto di casa
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('casa-scontrini', 'casa-scontrini', false)
on conflict (id) do nothing;

drop policy if exists casa_foto_leggi on storage.objects;
create policy casa_foto_leggi on storage.objects
  for select to authenticated
  using (bucket_id = 'casa-scontrini' and (select casa_privata.sono_io()));
drop policy if exists casa_foto_carica on storage.objects;
create policy casa_foto_carica on storage.objects
  for insert to authenticated
  with check (bucket_id = 'casa-scontrini' and (select casa_privata.sono_io()));
drop policy if exists casa_foto_togli on storage.objects;
create policy casa_foto_togli on storage.objects
  for delete to authenticated
  using (bucket_id = 'casa-scontrini' and (select casa_privata.sono_io()));

-- ---------------------------------------------------------------------
-- Verifica (tutto annullato alla fine)
-- ---------------------------------------------------------------------
do $verifica$
declare
  io constant uuid := gen_random_uuid();
  altro constant uuid := gen_random_uuid();
  foto constant uuid := gen_random_uuid();
  quante int;
  respinta boolean := false;
begin
  begin
    delete from casa_privata.proprietario;
    insert into casa_privata.proprietario (user_id) values (io);

    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', io, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', io::text, true);
    insert into casa_privata.scontrini (id, negozio) values (foto, 'prova');
    perform casa_privata.registra_scontrino(foto, 2, current_date, 'prova', true);
    select count(*) into quante from casa_privata.movimenti where nota = 'prova' and riferimento like 'cc:%';
    if quante <> 2 then
      raise exception 'VERIFICA: con la carta servono due righe, ne risultano %.', quante;
    end if;
    begin
      perform casa_privata.registra_scontrino(foto, 2, current_date, 'prova', false);
    exception when raise_exception then
      respinta := true;
    end;
    if not respinta then
      raise exception 'VERIFICA: lo stesso scontrino si registra due volte.';
    end if;

    perform set_config('request.jwt.claims', json_build_object('sub', altro, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', altro::text, true);
    select count(*) into quante from casa_privata.scontrini;
    if quante <> 0 then
      raise exception 'VERIFICA: un altro accesso legge gli scontrini di casa.';
    end if;

    raise exception using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then
    null;
  end;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000005', 'gli_scontrini_di_casa') on conflict (version) do nothing;
