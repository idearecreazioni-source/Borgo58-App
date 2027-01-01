-- =====================================================================
-- IL CONTRATTO DI AFFITTO — 01/01/2027
-- =====================================================================
--
-- Correzione di Alessio, prima che il tipo arrivasse su work: il documento
-- è il contratto di affitto registrato, la ricevuta è facoltativa. Il
-- valore creato dalla 20261231000006 cambia nome.
-- =====================================================================

alter type cash_document_type rename value 'contratto_e_ricevuta' to 'contratto_di_affitto';

do $verifica$
begin
  perform 'contratto_di_affitto'::cash_document_type;
  raise notice 'Fatto: il tipo di documento si chiama «Contratto di affitto».';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000007', 'il_contratto_di_affitto')
on conflict (version) do nothing;
