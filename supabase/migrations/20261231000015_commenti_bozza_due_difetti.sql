-- Dalla revisione: spostare un commento via da una bozza confermata passava, e
-- un commento scritto mentre la bozza diventava ricetta restava indietro.
create or replace function custodisci_commento_bozza() returns trigger
language plpgsql set search_path to 'public' as $$
declare v_bozze uuid[];
begin
  if pg_trigger_depth() = 1 then
    if tg_op = 'INSERT' then v_bozze := array[new.bozza_id];
    elsif tg_op = 'UPDATE' then v_bozze := array[new.bozza_id, old.bozza_id];
    else v_bozze := array[old.bozza_id];
    end if;
    -- Prima si aspetta una conferma in corso, poi si legge com'è finita.
    perform 1 from bozze_ricetta where id = any(v_bozze) order by id for share;
    if exists (select 1 from bozze_ricetta where id = any(v_bozze) and promossa_il is not null) then
      raise exception 'Questa bozza è già diventata ricetta: i commenti si scrivono negli appunti della ricetta.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

do $verifica$
begin
  if has_function_privilege('anon', 'custodisci_commento_bozza()', 'execute') then
    raise exception 'VERIFICA: funzione aperta alla chiave pubblica.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000015', 'commenti_bozza_due_difetti')
on conflict (version) do nothing;
