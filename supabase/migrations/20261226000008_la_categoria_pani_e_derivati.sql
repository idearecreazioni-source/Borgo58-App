-- Una categoria di ricetta in più: «Pani e derivati» (26/12/2026, richiesta di Alessio).
--
-- ⚠️ `alter type ... add value` sta su un'istruzione sua: il valore si può usare solo dopo che è stato scritto.
-- Vive nel Ricettario e nelle bozze; non ha (ancora) una sezione nel menu stampato.

alter type recipe_category add value if not exists 'pani_derivati' before 'finger_food';

do $verifica$
begin
  if not ('pani_derivati' = any (enum_range(null::recipe_category)::text[])) then
    raise exception 'VERIFICA: la categoria pani_derivati non c''è.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000008', 'la_categoria_pani_e_derivati')
on conflict (version) do nothing;
