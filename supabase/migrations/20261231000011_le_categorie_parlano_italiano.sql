-- Due difetti trovati dai controlli della 645: blocchi senza spiegazione in
-- italiano e due funzioni di trigger eseguibili con la sola chiave pubblica.
revoke all on function sottocategoria_della_sua_categoria() from public, anon;
revoke all on function custodisci_categoria_ricetta() from public, anon;

comment on constraint bozze_categoria_nota on bozze_ricetta is
  'Questa categoria non esiste nel Ricettario: scegline una dall''elenco.';
comment on constraint bozze_sottocategoria_nota on bozze_ricetta is
  'Questa sottocategoria non appartiene alla categoria scelta.';
comment on constraint recipes_categoria_nota on recipes is
  'Questa categoria non esiste nel Ricettario, o ha ancora delle ricette: si nasconde, non si cancella.';
comment on constraint recipes_sottocategoria_nota on recipes is
  'Questa sottocategoria non appartiene alla categoria scelta, o ha ancora delle ricette: si nasconde, non si cancella.';
comment on constraint menu_items_categoria_nota on menu_items is
  'Questa categoria non esiste, o ha ancora piatti in un menu.';
comment on constraint daily_menu_categoria_nota on daily_menu_items is
  'Questa categoria non esiste, o ha ancora piatti del giorno.';
comment on constraint categorie_ricetta_codice_check on categorie_ricetta is
  'Il codice di una categoria ha solo lettere minuscole, numeri e trattini bassi.';
comment on constraint categorie_ricetta_nome_check on categorie_ricetta is
  'Il nome della categoria non può essere vuoto né troppo lungo.';
comment on constraint categorie_ricetta_nome_key on categorie_ricetta is
  'C''è già una categoria con questo nome.';
comment on constraint il_finger_non_ha_una_sezione on categorie_ricetta is
  'I finger food non hanno una sezione propria nel menu.';
comment on constraint sottocategorie_ricetta_categoria_fkey on sottocategorie_ricetta is
  'La categoria di questa sottocategoria non esiste, o ha ancora sottocategorie: si nasconde, non si cancella.';
comment on constraint sottocategorie_ricetta_categoria_nome_key on sottocategorie_ricetta is
  'In questa categoria c''è già una sottocategoria con questo nome.';
comment on constraint sottocategorie_ricetta_nome_check on sottocategorie_ricetta is
  'Il nome della sottocategoria non può essere vuoto né troppo lungo.';

do $verifica$
begin
  if has_function_privilege('anon', 'sottocategoria_della_sua_categoria()', 'execute')
     or has_function_privilege('anon', 'custodisci_categoria_ricetta()', 'execute') then
    raise exception 'Le funzioni sono ancora aperte alla chiave pubblica.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000011', 'le_categorie_parlano_italiano')
on conflict (version) do nothing;
