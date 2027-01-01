-- =====================================================================
-- LA RICEVUTA DA PRIVATO — 01/01/2027
-- =====================================================================
--
-- Richiesta di Alessio: un bene usato comprato da un privato (il forno) ha
-- il bonifico e la ricevuta di vendita firmata. Vale come documentato:
-- le funzioni guardano `tipo_documento <> 'non_documentato'`.
-- =====================================================================

alter type cash_document_type add value if not exists 'ricevuta_da_privato';

do $verifica$
begin
  perform 'ricevuta_da_privato'::cash_document_type;
  raise notice 'Fatto: si può registrare un acquisto con la ricevuta di un privato.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000008', 'la_ricevuta_da_privato')
on conflict (version) do nothing;
