-- =====================================================================
-- CONTRATTO E RICEVUTA — 01/01/2027
-- =====================================================================
--
-- Richiesta di Alessio: l'affitto pagato a un privato senza partita IVA ha
-- un contratto registrato, il bonifico e la ricevuta. Fattura e scontrino
-- sarebbero falsi; «non documentato» lo toglierebbe dalle spese deducibili
-- (§6) quando il documento c'è.
--
-- ⚠️ È un TIPO DI DOCUMENTO, non una causale. Conta come documentato senza
-- altre modifiche: le funzioni (`rettifiche_fiscali`,
-- `costi_da_classificare`) guardano `tipo_documento <> 'non_documentato'`.
--
-- ⚠️ L'`alter type` sta su una riga sua, FUORI dal blocco di verifica
-- (CLAUDE.md §6: dentro lo stesso blocco il valore non sarebbe usabile).
-- =====================================================================

alter type cash_document_type add value if not exists 'contratto_e_ricevuta';

comment on column cash_movements.tipo_documento is
  'Ogni tipo diverso da non_documentato vale come documento nei calcoli fiscali; non_documentato è tracciato ma escluso (§3.4).';

do $verifica$
begin
  perform 'contratto_e_ricevuta'::cash_document_type;
  raise notice 'Fatto: si può registrare una spesa con contratto e ricevuta.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261231000006', 'contratto_e_ricevuta')
on conflict (version) do nothing;
