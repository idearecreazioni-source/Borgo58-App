-- LA STANZA DI CASA (30/12/2026) — passo 1.
--
-- L'economia di casa entra nel gestionale in uno schema suo, `casa_privata`: non usa
-- le tabelle dell'azienda (quindi cassa, fisco, proiezioni, esportazioni e
-- MEMO non la vedono) e la legge un accesso solo, quello scritto in
-- `casa_privata.proprietario`. Non basta essere titolare.
--
-- La stanza nasce CHIUSA: finché `casa_privata.proprietario` è vuota non entra
-- nessuno. La riga la scrive il trasloco, con la chiave di servizio.
--
-- ⚠️ Il nome `casa` su Casa (il PC) è già preso dal blocco del cloud
-- (`scripts/casa-comune.mjs`): per questo `casa_privata`.
--
-- Nessuna funzione o vista di `public` deve nominare questo schema: lo
-- controlla `tests/unita/la-stanza-di-casa.test.js`.

create schema if not exists casa_privata;
revoke all on schema casa_privata from public, anon;
grant usage on schema casa_privata to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 1. Il proprietario: una riga sola
-- ---------------------------------------------------------------------
-- Senza chiave esterna su `auth.users`: la verifica qui sotto e i ripristini
-- usano identificativi che lì non ci sono.
create table if not exists casa_privata.proprietario (
  user_id uuid primary key,
  unico boolean not null default true,
  constraint casa_un_solo_proprietario unique (unico),
  constraint casa_proprietario_riga_unica check (unico)
);
comment on constraint casa_un_solo_proprietario on casa_privata.proprietario is
  'La stanza di casa ha un proprietario solo.';
comment on constraint casa_proprietario_riga_unica on casa_privata.proprietario is
  'La stanza di casa ha un proprietario solo.';

alter table casa_privata.proprietario enable row level security;
revoke all on casa_privata.proprietario from public, anon, authenticated;
grant select on casa_privata.proprietario to authenticated;
grant all on casa_privata.proprietario to service_role;
drop policy if exists casa_proprietario_la_sua on casa_privata.proprietario;
create policy casa_proprietario_la_sua on casa_privata.proprietario
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function casa_privata.sono_io()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from casa_privata.proprietario where user_id = (select auth.uid()));
$$;
revoke all on function casa_privata.sono_io() from public, anon;
grant execute on function casa_privata.sono_io() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Movimenti e rate
-- ---------------------------------------------------------------------
create table if not exists casa_privata.movimenti (
  id uuid primary key default gen_random_uuid(),
  direzione text not null,
  importo numeric(12,2) not null,
  data date not null,
  categoria text not null,
  mezzo text not null default 'cassa',
  nota text,
  riferimento text,
  creato_il timestamptz not null default now(),
  constraint casa_movimento_verso check (direzione in ('entrata', 'uscita')),
  constraint casa_movimento_importo check (importo > 0),
  constraint casa_movimento_categoria check (btrim(categoria) <> ''),
  constraint casa_movimento_mezzo check (mezzo in ('cassa', 'banca'))
);
comment on constraint casa_movimento_verso on casa_privata.movimenti is 'Un movimento di casa è un''entrata o un''uscita.';
comment on constraint casa_movimento_importo on casa_privata.movimenti is 'L''importo deve essere maggiore di zero.';
comment on constraint casa_movimento_categoria on casa_privata.movimenti is 'Un movimento di casa ha una categoria.';
comment on constraint casa_movimento_mezzo on casa_privata.movimenti is 'I soldi di casa sono in contanti o sul libretto.';
create index if not exists casa_movimenti_per_data on casa_privata.movimenti (data desc, creato_il desc);

create table if not exists casa_privata.rate (
  id uuid primary key default gen_random_uuid(),
  descrizione text not null,
  importo numeric(12,2) not null,
  scade_il date not null,
  movimento_id uuid references casa_privata.movimenti (id) on delete set null,
  creato_il timestamptz not null default now(),
  constraint casa_rata_importo check (importo > 0)
);
comment on constraint casa_rata_importo on casa_privata.rate is 'L''importo di una rata deve essere maggiore di zero.';
comment on column casa_privata.rate.movimento_id is
  'La spesa che l''ha pagata. Vuoto = da pagare: cancellando la spesa la rata torna da pagare.';
create index if not exists casa_rate_movimento on casa_privata.rate (movimento_id);

alter table casa_privata.movimenti enable row level security;
alter table casa_privata.rate enable row level security;
revoke all on casa_privata.movimenti, casa_privata.rate from public, anon, authenticated;
grant select, insert, update, delete on casa_privata.movimenti, casa_privata.rate to authenticated;
grant all on casa_privata.movimenti, casa_privata.rate to service_role;
drop policy if exists casa_movimenti_solo_io on casa_privata.movimenti;
create policy casa_movimenti_solo_io on casa_privata.movimenti
  for all to authenticated
  using ((select casa_privata.sono_io()))
  with check ((select casa_privata.sono_io()));
drop policy if exists casa_rate_solo_io on casa_privata.rate;
create policy casa_rate_solo_io on casa_privata.rate
  for all to authenticated
  using ((select casa_privata.sono_io()))
  with check ((select casa_privata.sono_io()));

-- ---------------------------------------------------------------------
-- 3. Verifica: la stanza si apre a uno solo (tutto annullato alla fine)
-- ---------------------------------------------------------------------
do $verifica$
declare
  io constant uuid := gen_random_uuid();
  altro constant uuid := gen_random_uuid();
  quante int;
  respinta boolean := false;
begin
  if has_schema_privilege('anon', 'casa_privata', 'usage') then
    raise exception 'VERIFICA: chi non è entrato arriva alla stanza di casa_privata.';
  end if;

  begin
    delete from casa_privata.proprietario;
    insert into casa_privata.proprietario (user_id) values (io);
    insert into casa_privata.movimenti (direzione, importo, data, categoria) values ('uscita', 1, current_date, 'prova');

    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object('sub', io, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', io::text, true);
    select count(*) into quante from casa_privata.movimenti;
    if quante < 1 then
      raise exception 'VERIFICA: il proprietario non vede i suoi movimenti.';
    end if;

    perform set_config('request.jwt.claims', json_build_object('sub', altro, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', altro::text, true);
    select count(*) into quante from casa_privata.movimenti;
    if quante <> 0 then
      raise exception 'VERIFICA: un altro accesso legge i movimenti di casa_privata.';
    end if;
    begin
      insert into casa_privata.movimenti (direzione, importo, data, categoria) values ('uscita', 1, current_date, 'prova');
    exception when insufficient_privilege then
      respinta := true;
    end;
    if not respinta then
      raise exception 'VERIFICA: un altro accesso scrive nella stanza di casa_privata.';
    end if;

    raise exception using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then
    null; -- tutto giusto: il blocco si annulla, ruolo e righe di prova compresi
  end;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261230000003', 'la_stanza_di_casa') on conflict (version) do nothing;
