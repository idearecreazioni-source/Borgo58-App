-- =====================================================================
-- LE CATEGORIE DEL RICETTARIO: CIÒ CHE HANNO TROVATO LE REVISIONI
-- =====================================================================
--
-- 1. Rinominare una sottocategoria usata da una bozza già confermata
--    falliva: la cascata tocca la bozza, e la guardia la rifiutava.
-- 2. Senza il tipo chiuso, la dettatura non sapeva più quali categorie
--    esistono: il catalogo va dichiarato.
-- 3. Le due tabelle nuove vanno classificate nel perimetro del registro.
-- =====================================================================

create or replace function vieta_bozza_promossa() returns trigger
language plpgsql set search_path to 'public' as $function$
begin
  -- ⚠️ Si cancella solo quando la ricetta non c'e' piu': a quel punto la
  --    traccia non racconta piu' niente, e tenerla per forza sarebbe un
  --    vicolo cieco.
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
    -- Il nome di una sottocategoria rinominata arriva dalla chiave esterna
    -- (trigger dentro trigger), non da chi corregge la bozza.
    if pg_trigger_depth() > 1
       and (to_jsonb(new) - 'sottocategoria' - 'updated_at')
         = (to_jsonb(old) - 'sottocategoria' - 'updated_at') then
      return new;
    end if;
    raise exception 'Questa bozza e'' gia'' diventata ricetta: le correzioni si fanno sulla ricetta, nel Ricettario.';
  end if;
  return new;
end
$function$;

insert into cataloghi_vocabolario (tabella, colonna_codice, perche)
values ('categorie_ricetta', 'codice', 'Le categorie del Ricettario, diventate dati il 02/01/2027.')
on conflict (tabella) do nothing;

insert into perimetro_registro (tabella, dentro, ragione) values
  ('categorie_ricetta', false, 'Configurazione: le categorie del Ricettario, come quelle dei prodotti.'),
  ('sottocategorie_ricetta', false, 'Configurazione: le sottocategorie del Ricettario.')
on conflict (tabella) do nothing;

-- `vocabolari_chiusi()` elenca i codici di ogni catalogo per nome: si
-- aggiunge il nostro nel testo vivo.
do $cataloghi$
declare
  v_def text; v_nuovo text;
begin
  select replace(pg_get_functiondef('vocabolari_chiusi()'::regprocedure), E'\r', '') into v_def;
  if position('categorie_ricetta' in v_def) > 0 then return; end if;
  v_nuovo := replace(v_def, 'from (select * from categorie_ingrediente) x',
    'from (select codice, ''categorie_ingrediente''::text as t from categorie_ingrediente
                  union all select codice, ''categorie_ricetta'' from categorie_ricetta) x');
  v_nuovo := replace(v_nuovo, 'where cat.tabella = ''categorie_ingrediente'')', 'where x.t = cat.tabella)');
  if position('categorie_ricetta' in v_nuovo) = 0 or position('where x.t = cat.tabella)' in v_nuovo) = 0 then
    raise exception 'In vocabolari_chiusi non trovo il testo da cambiare.';
  end if;
  execute v_nuovo;
end $cataloghi$;

do $verifica$
begin
  if valore_del_vocabolario('recipes', 'category', 'inventata') is not null then
    raise exception 'VERIFICA: una categoria inventata passa ancora.';
  end if;
  if valore_del_vocabolario('recipes', 'category', 'primo') is distinct from 'primo' then
    raise exception 'VERIFICA: «primo» non viene riconosciuto.';
  end if;
  raise notice 'Fatto: le categorie del Ricettario sono riconosciute e classificate.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000010', 'le_categorie_due_correzioni')
on conflict (version) do nothing;
