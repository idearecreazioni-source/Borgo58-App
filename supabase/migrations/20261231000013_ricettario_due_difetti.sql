-- Difetti trovati dalle revisioni sulla 000012.
-- 1. Rinominare un tag usato falliva: le ricette venivano riscritte prima che
--    l'elenco avesse il nome nuovo, e il nome nuovo vi entrava da solo.
drop trigger if exists trg_tag_ricetta_custodia on tag_ricetta;
create trigger trg_tag_ricetta_custodia before delete on tag_ricetta
  for each row execute function custodisci_tag_ricetta();
drop trigger if exists trg_tag_ricetta_rinomina on tag_ricetta;
create trigger trg_tag_ricetta_rinomina after update of nome on tag_ricetta
  for each row execute function custodisci_tag_ricetta();

-- 2. Cambiare la categoria di un piatto in un menu non è rimetterlo in carta.
drop trigger if exists trg_menu_con_ingredienti_da_collegare on menu_items;
create trigger trg_menu_con_ingredienti_da_collegare
  before insert or update of recipe_id, menu_id on menu_items
  for each row execute function vieta_menu_con_ingredienti_da_collegare();
drop trigger if exists trg_menu_con_preparazioni_scoperte on menu_items;
create trigger trg_menu_con_preparazioni_scoperte
  before insert or update of recipe_id, menu_id on menu_items
  for each row execute function vieta_uso_con_preparazioni_scoperte();

-- 3. Niente unioni dentro «Finger food», e i nomi doppi detti in chiaro.
create or replace function unisci_categorie_ricetta(p_da text, p_in text) returns void
language plpgsql set search_path to 'public' as $$
declare da categorie_ricetta; verso categorie_ricetta; v_doppie text;
begin
  if not is_titolare() then raise exception 'Solo il titolare unisce le voci.' using errcode = '42501'; end if;
  select * into da from categorie_ricetta where codice = p_da;
  select * into verso from categorie_ricetta where codice = p_in;
  if da.codice is null or verso.codice is null or p_da = p_in or da.per <> verso.per then
    raise exception 'Si uniscono due categorie diverse dello stesso elenco.';
  end if;
  if p_in = 'finger_food' then raise exception 'In «Finger food» non si uniscono altre categorie.'; end if;
  if da.di_sistema then raise exception '«%» è una categoria di partenza: si può nascondere, non unire in un''altra.', da.nome; end if;
  if not verso.in_menu and (exists (select 1 from menu_items where category = p_da)
       or exists (select 1 from daily_menu_items where category = p_da)) then
    raise exception 'In «%» ci sono piatti in un menu, e «%» non compare nel menu.', da.nome, verso.nome;
  end if;
  select string_agg('«' || a.nome || '»', ', ') into v_doppie
    from sottocategorie_ricetta a join sottocategorie_ricetta b on b.nome = a.nome
   where a.categoria = p_da and b.categoria = p_in;
  if v_doppie is not null then
    raise exception 'Le due categorie hanno sottocategorie con lo stesso nome (%): rinominane una prima di unire.', v_doppie;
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

do $verifica$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_tag_ricetta_rinomina') then
    raise exception 'VERIFICA: manca il trigger della rinomina.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000013', 'ricettario_due_difetti')
on conflict (version) do nothing;
