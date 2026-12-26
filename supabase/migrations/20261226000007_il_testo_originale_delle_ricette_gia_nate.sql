-- Le ricette già nate da una bozza riprendono il testo originale delle righe da collegare (26/12/2026).
--
-- Riempie solo la colonna nuova e solo dove è vuota, dalla bozza da cui la ricetta è nata (stessa posizione e nome).

do $riempi$
declare
  v_n integer;
begin
  update ricetta_ingredienti_da_collegare d
     set testo_originale = i.testo_originale
    from bozze_ricetta b
    join bozze_ricetta_ingredienti i on i.bozza_id = b.id and i.ingredient_id is null
   where b.ricetta_id = d.recipe_id
     and i.posizione = d.posizione
     and btrim(i.nome) = d.nome
     and d.testo_originale is null
     and i.testo_originale is not null;
  get diagnostics v_n = row_count;
  raise notice 'Fatto: % righe hanno ripreso il testo originale.', v_n;
end $riempi$;

insert into applied_migrations (version, name)
values ('20261226000007', 'il_testo_originale_delle_ricette_gia_nate')
on conflict (version) do nothing;
