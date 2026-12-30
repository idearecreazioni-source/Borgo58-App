-- MEMO propone le modifiche (30/12/2026): le due regole di `memo_proposte` spiegate in italiano.
comment on constraint memo_proposta_tipo on memo_proposte is
  'MEMO puo'' proporre solo un''operazione del gestionale, un inserimento, una modifica o una cancellazione.';
comment on constraint memo_proposta_stato on memo_proposte is
  'Una proposta di MEMO puo'' essere solo in attesa, in corso, eseguita, rifiutata, non riuscita o scaduta.';

do $verifica$
begin
  if exists (select 1 from pg_constraint c
              where c.conname in ('memo_proposta_tipo','memo_proposta_stato')
                and obj_description(c.oid, 'pg_constraint') is null) then
    raise exception 'VERIFICA: una regola di memo_proposte non ha la sua frase.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261230000002', 'memo_proposte_vincoli_in_italiano') on conflict (version) do nothing;
