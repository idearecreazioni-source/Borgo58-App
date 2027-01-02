-- =====================================================================
-- RICETTARIO: DUE ELENCHI, SOTTOCATEGORIE A LIVELLI, TAG — 02/01/2027
-- =====================================================================
-- ⚠️ Il nome di una sottocategoria resta unico DENTRO LA CATEGORIA, a
-- qualunque livello: le ricette lo tengono scritto (chiave esterna a
-- cascata), e due «Fredde» nella stessa categoria non si distinguerebbero.
-- ⚠️ Nessun vincolo lega il tipo di ricetta al tipo di categoria: le
-- ricette di oggi restano dove sono finché non le riassegna lui.
-- =====================================================================

alter table categorie_ricetta add column if not exists per text not null default 'piatti';
alter table categorie_ricetta add constraint categoria_per_chi check (per in ('piatti', 'preparazioni'));
update categorie_ricetta set per = 'preparazioni', in_menu = false where lower(btrim(nome)) = 'salse e conserve';
alter table categorie_ricetta add constraint preparazioni_fuori_dal_menu check (per = 'piatti' or not in_menu);

alter table sottocategorie_ricetta add column if not exists madre uuid;
alter table sottocategorie_ricetta add constraint sottocategoria_sotto_nota
  foreign key (madre) references sottocategorie_ricetta(id);
create index if not exists sottocategorie_ricetta_madre on sottocategorie_ricetta (madre);

create or replace function controlla_albero_sottocategorie() returns trigger
language plpgsql set search_path to 'public' as $$
declare v_su uuid := new.madre; v_passi int := 0;
begin
  if new.madre is not null and not exists (
       select 1 from sottocategorie_ricetta where id = new.madre and categoria = new.categoria) then
    raise exception 'Si mette sotto una voce della stessa categoria.';
  end if;
  while v_su is not null loop
    if v_su = new.id or v_passi > 20 then
      raise exception 'Una voce non può stare sotto se stessa o sotto una sua sotto-voce.';
    end if;
    select madre into v_su from sottocategorie_ricetta where id = v_su;
    v_passi := v_passi + 1;
  end loop;
  return new;
end $$;
drop trigger if exists trg_sottocategorie_albero on sottocategorie_ricetta;
create trigger trg_sottocategorie_albero before insert or update on sottocategorie_ricetta
  for each row execute function controlla_albero_sottocategorie();

-- Spostando una voce in un'altra categoria, le sue sotto-voci la seguono.
create or replace function porta_le_sottovoci() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.categoria is distinct from old.categoria then
    update sottocategorie_ricetta set categoria = new.categoria where madre = new.id;
  end if;
  return null;
end $$;
drop trigger if exists trg_sottocategorie_seguono on sottocategorie_ricetta;
create trigger trg_sottocategorie_seguono after update on sottocategorie_ricetta
  for each row execute function porta_le_sottovoci();

-- La traccia di una bozza confermata segue i nomi dell'elenco, e nient'altro.
create or replace function vieta_bozza_promossa() returns trigger
language plpgsql set search_path to 'public' as $function$
begin
  if tg_op = 'DELETE' then
    if old.promossa_il is not null and old.ricetta_id is not null then
      raise exception 'Questa bozza e'' gia'' diventata ricetta il %, e resta come traccia di da dove viene. Se la ricetta non ti serve, toglila dal Ricettario.',
        to_char(old.promossa_il at time zone 'Europe/Rome', 'DD/MM/YYYY');
    end if;
    return old;
  end if;

  if old.promossa_il is not null then
    if new.ricetta_id is null
       and (to_jsonb(new) - 'ricetta_id' - 'updated_at')
         = (to_jsonb(old) - 'ricetta_id' - 'updated_at') then
      return new;
    end if;
    if (pg_trigger_depth() > 1 or current_setting('borgo.riordino', true) = 'si')
       and (to_jsonb(new) - 'categoria' - 'sottocategoria' - 'tags' - 'updated_at')
         = (to_jsonb(old) - 'categoria' - 'sottocategoria' - 'tags' - 'updated_at') then
      return new;
    end if;
    raise exception 'Questa bozza e'' gia'' diventata ricetta: le correzioni si fanno sulla ricetta, nel Ricettario.';
  end if;
  return new;
end
$function$;

create table if not exists gruppi_tag_ricetta (
  id     uuid primary key default gen_random_uuid(),
  nome   text not null constraint gruppo_tag_nome_unico unique
         constraint gruppo_tag_nome_sensato check (btrim(nome) <> '' and char_length(nome) <= 40),
  ordine int not null default 100,
  attivo boolean not null default true
);
create table if not exists tag_ricetta (
  id        uuid primary key default gen_random_uuid(),
  gruppo_id uuid constraint tag_gruppo_noto references gruppi_tag_ricetta(id),
  nome      text not null constraint tag_nome_unico unique
            constraint tag_nome_pulito check (nome = lower(btrim(nome)) and nome <> '' and char_length(nome) <= 30),
  ordine    int not null default 100,
  attivo    boolean not null default true
);

alter table gruppi_tag_ricetta enable row level security;
alter table tag_ricetta enable row level security;
revoke all on gruppi_tag_ricetta, tag_ricetta from public, anon, authenticated;
grant select, insert, update, delete on gruppi_tag_ricetta, tag_ricetta to authenticated;
create policy gruppi_tag_ricetta_select on gruppi_tag_ricetta for select to authenticated using (true);
create policy gruppi_tag_ricetta_scrittura on gruppi_tag_ricetta for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));
create policy tag_ricetta_select on tag_ricetta for select to authenticated using (true);
create policy tag_ricetta_scrittura on tag_ricetta for all to authenticated
  using ((select is_titolare())) with check ((select is_titolare()));

insert into gruppi_tag_ricetta (nome, ordine) values
  ('Sapore', 10), ('Consistenza', 20), ('Tecnica', 30), ('Cucina', 40)
on conflict (nome) do nothing;

insert into tag_ricetta (nome)
  select distinct lower(btrim(t)) from (
    select unnest(tags) t from recipes union all select unnest(tags) from bozze_ricetta) x
  where btrim(t) <> '' and char_length(btrim(t)) <= 30
on conflict (nome) do nothing;

-- Un tag arrivato da una lettura (link, foto) entra nell'elenco, senza gruppo.
create or replace function registra_tag_nuovi() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.tags is not null then
    insert into tag_ricetta (nome)
      select distinct t from unnest(new.tags) t
       where t = lower(btrim(t)) and t <> '' and char_length(t) <= 30 and is_titolare()
    on conflict (nome) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists trg_recipes_tag on recipes;
create trigger trg_recipes_tag after insert or update of tags on recipes
  for each row execute function registra_tag_nuovi();
drop trigger if exists trg_bozze_tag on bozze_ricetta;
create trigger trg_bozze_tag after insert or update of tags on bozze_ricetta
  for each row execute function registra_tag_nuovi();

-- Sostituisce un tag in un elenco, senza lasciare doppioni e nello stesso ordine.
create or replace function tag_sostituito(p_tags text[], p_da text, p_a text) returns text[]
language sql immutable set search_path to 'public' as $$
  select coalesce(array_agg(t order by primo), '{}')
    from (select case when x = p_da then p_a else x end t, min(i) primo
            from unnest(p_tags) with ordinality u(x, i) group by 1) s
$$;

create or replace function custodisci_tag_ricetta() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from recipes where old.nome = any(tags))
       or exists (select 1 from bozze_ricetta where old.nome = any(tags)) then
      raise exception using errcode = '23503', message = 'Questo tag è usato: si nasconde o si unisce.';
    end if;
    return old;
  end if;
  if new.nome <> old.nome then
    update recipes set tags = tag_sostituito(tags, old.nome, new.nome) where old.nome = any(tags);
    update bozze_ricetta set tags = tag_sostituito(tags, old.nome, new.nome) where old.nome = any(tags);
  end if;
  return new;
end $$;
drop trigger if exists trg_tag_ricetta_custodia on tag_ricetta;
create trigger trg_tag_ricetta_custodia before update or delete on tag_ricetta
  for each row execute function custodisci_tag_ricetta();

-- UNIRE due voci doppie. Girano coi permessi di chi chiama (RLS).
create or replace function unisci_tag_ricetta(p_da uuid, p_in uuid) returns void
language plpgsql set search_path to 'public' as $$
declare v_da text; v_in text;
begin
  if not is_titolare() then raise exception 'Solo il titolare unisce le voci.' using errcode = '42501'; end if;
  select nome into v_da from tag_ricetta where id = p_da;
  select nome into v_in from tag_ricetta where id = p_in;
  if v_da is null or v_in is null or p_da = p_in then raise exception 'Scegli due tag diversi.'; end if;
  perform set_config('borgo.riordino', 'si', true);
  update recipes set tags = tag_sostituito(tags, v_da, v_in) where v_da = any(tags);
  update bozze_ricetta set tags = tag_sostituito(tags, v_da, v_in) where v_da = any(tags);
  delete from tag_ricetta where id = p_da;
  perform set_config('borgo.riordino', '', true);
end $$;

create or replace function unisci_sottocategorie_ricetta(p_da uuid, p_in uuid) returns void
language plpgsql set search_path to 'public' as $$
declare da sottocategorie_ricetta; verso sottocategorie_ricetta;
begin
  if not is_titolare() then raise exception 'Solo il titolare unisce le voci.' using errcode = '42501'; end if;
  select * into da from sottocategorie_ricetta where id = p_da;
  select * into verso from sottocategorie_ricetta where id = p_in;
  if da.id is null or verso.id is null or p_da = p_in or da.categoria <> verso.categoria then
    raise exception 'Si uniscono due sottocategorie diverse della stessa categoria.';
  end if;
  perform set_config('borgo.riordino', 'si', true);
  -- La voce che resta, se stava sotto quella che sparisce, ne prende il posto.
  if exists (
    with recursive sotto as (
      select id from sottocategorie_ricetta where madre = p_da
      union all select s.id from sottocategorie_ricetta s join sotto on s.madre = sotto.id)
    select 1 from sotto where id = p_in) then
    update sottocategorie_ricetta set madre = da.madre where id = p_in;
  end if;
  update sottocategorie_ricetta set madre = p_in where madre = p_da;
  update recipes set subcategory = verso.nome where category = da.categoria and subcategory = da.nome;
  update bozze_ricetta set sottocategoria = verso.nome where categoria = da.categoria and sottocategoria = da.nome;
  delete from sottocategorie_ricetta where id = p_da;
  perform set_config('borgo.riordino', '', true);
end $$;

create or replace function unisci_categorie_ricetta(p_da text, p_in text) returns void
language plpgsql set search_path to 'public' as $$
declare da categorie_ricetta; verso categorie_ricetta;
begin
  if not is_titolare() then raise exception 'Solo il titolare unisce le voci.' using errcode = '42501'; end if;
  select * into da from categorie_ricetta where codice = p_da;
  select * into verso from categorie_ricetta where codice = p_in;
  if da.codice is null or verso.codice is null or p_da = p_in or da.per <> verso.per then
    raise exception 'Si uniscono due categorie diverse dello stesso elenco.';
  end if;
  if da.di_sistema then raise exception '«%» è una categoria di partenza: si può nascondere, non unire in un''altra.', da.nome; end if;
  if not verso.in_menu and (exists (select 1 from menu_items where category = p_da)
       or exists (select 1 from daily_menu_items where category = p_da)) then
    raise exception 'In «%» ci sono piatti in un menu, e «%» non compare nel menu.', da.nome, verso.nome;
  end if;
  perform set_config('borgo.riordino', 'si', true);
  update sottocategorie_ricetta set categoria = p_in where categoria = p_da and madre is null;
  update recipes set category = p_in where category = p_da;
  update bozze_ricetta set categoria = p_in where categoria = p_da;
  update menu_items set category = p_in where category = p_da;
  update daily_menu_items set category = p_in where category = p_da;
  delete from categorie_ricetta where codice = p_da;
  perform set_config('borgo.riordino', '', true);
end $$;

revoke all on function controlla_albero_sottocategorie(), porta_le_sottovoci(), registra_tag_nuovi(),
  tag_sostituito(text[], text, text), custodisci_tag_ricetta(), unisci_tag_ricetta(uuid, uuid),
  unisci_sottocategorie_ricetta(uuid, uuid), unisci_categorie_ricetta(text, text) from public, anon;
grant execute on function tag_sostituito(text[], text, text), unisci_tag_ricetta(uuid, uuid),
  unisci_sottocategorie_ricetta(uuid, uuid), unisci_categorie_ricetta(text, text) to authenticated;

comment on constraint categoria_per_chi on categorie_ricetta is 'Una categoria è di piatti o di preparazioni.';
comment on constraint preparazioni_fuori_dal_menu on categorie_ricetta is
  'Una categoria di preparazioni non compare nel menu: prima spegni «Compare nel menu e in sala».';
comment on constraint sottocategoria_sotto_nota on sottocategorie_ricetta is
  'Ha delle sotto-voci: spostale o uniscile prima.';
comment on constraint gruppo_tag_nome_unico on gruppi_tag_ricetta is 'C''è già un gruppo con questo nome.';
comment on constraint gruppo_tag_nome_sensato on gruppi_tag_ricetta is 'Il nome del gruppo non può essere vuoto né troppo lungo.';
comment on constraint tag_nome_unico on tag_ricetta is 'C''è già un tag con questo nome.';
comment on constraint tag_nome_pulito on tag_ricetta is 'Un tag è minuscolo, non vuoto e lungo al massimo 30 caratteri.';
comment on constraint tag_gruppo_noto on tag_ricetta is 'Il gruppo contiene dei tag (si nasconde, non si cancella) oppure non esiste.';

insert into perimetro_registro (tabella, dentro, ragione) values
  ('gruppi_tag_ricetta', false, 'Configurazione: i gruppi dei tag del Ricettario.'),
  ('tag_ricetta', false, 'Configurazione: i tag del Ricettario.')
on conflict (tabella) do nothing;

do $verifica$
begin
  if (select count(*) from gruppi_tag_ricetta) < 4 then raise exception 'VERIFICA: mancano i gruppi dei tag.'; end if;
  if has_function_privilege('anon', 'unisci_categorie_ricetta(text, text)', 'execute')
     or has_function_privilege('anon', 'custodisci_tag_ricetta()', 'execute') then
    raise exception 'VERIFICA: funzioni aperte alla chiave pubblica.';
  end if;
  if tag_sostituito(array['a','b','c'], 'c', 'a') is distinct from array['a','b'] then
    raise exception 'VERIFICA: la sostituzione dei tag non toglie i doppioni.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000012', 'ricettario_livelli_e_tag')
on conflict (version) do nothing;
