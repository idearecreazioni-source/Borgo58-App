-- ============================================================================
-- LO STATO «DA INCASSARE» — 30/11/2026
-- ============================================================================
--
-- Il conto di chi ha consumato e paga un altro giorno (piano «Chiudi, pagamento in seguito»,
-- approvato da Alessio il 29/11). Qui nasce SOLO il valore dello stato.
--
-- ⚠️ UN VALORE NUOVO DI UN ENUM SI AGGIUNGE IN UNA MIGRAZIONE A SE': dentro la stessa transazione il valore
--    non si puo' ancora usare. Per questo la 20261130000002 (che lo usa) e' un file separato.
--    Stesso schema di `non_si_e_presentato` (20260822000004) e `servita` (20260821000004).
--
-- Cosa significa: «ha consumato, i soldi non sono ancora entrati». NON e' «incassato senza scontrino».
-- ============================================================================

alter type order_status add value if not exists 'da_incassare';

do $verifica$
begin
  if not exists (
    select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
     where t.typname = 'order_status' and e.enumlabel = 'da_incassare'
  ) then
    raise exception 'VERIFICA: lo stato da_incassare non esiste.';
  end if;
  raise notice 'verifica: lo stato da_incassare esiste (si usa dalla migrazione successiva)';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000001', 'lo_stato_da_incassare')
on conflict (version) do nothing;
