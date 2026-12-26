-- MEMO cambia il PREVISTO di una voce del piano solo se glielo si chiede (26/12/2026).
--
-- Il 25/12, da un buono di materiale, MEMO ha proposto di portare una voce da 4.000 a 2.796,39: ha scambiato quanto
-- si è speso o ritirato per il nuovo previsto. Qui cambiano SOLO le istruzioni che il modello legge per quel tipo di
-- azione: nessuna funzione, nessun dato del piano. La proposta resta comunque da approvare.

update tipi_azione_vocale
   set istruzioni = istruzioni || E'\n  🔴 "importo" è il NUOVO PREVISTO e si compila SOLO se ha chiesto di cambiare il previsto o la cifra stimata, preventivata o confermata di quella voce («il previsto del forno portalo a 9.800», «il forno è confermato a 9.800»). Un acquisto, un buono, uno scontrino, una fattura, un pagamento o del materiale ritirato NON cambiano il previsto: non proporre questa azione per quelli, e non usare mai la loro cifra come "importo".'
 where tipo = 'piano_voce_aggiorna'
   and position('è il NUOVO PREVISTO' in istruzioni) = 0;

do $verifica$
declare
  v_n integer;
begin
  select count(*) into v_n from tipi_azione_vocale
   where tipo = 'piano_voce_aggiorna' and position('è il NUOVO PREVISTO' in istruzioni) > 0;
  if v_n <> 1 then
    raise exception 'VERIFICA: la regola sul previsto non è nelle istruzioni di piano_voce_aggiorna.';
  end if;
  raise notice 'Fatto: il previsto del piano si propone di cambiare solo su richiesta.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000001', 'memo_previsto_solo_se_chiesto')
on conflict (version) do nothing;
