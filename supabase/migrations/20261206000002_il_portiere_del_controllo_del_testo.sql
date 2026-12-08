-- =====================================================================
-- 20261206000002 — IL PORTIERE DEL CONTROLLO DEL TESTO NELLA FORMA SOLITA
-- =====================================================================
-- La 20261206000001 rifiutava gia' chi non e' il titolare, ma con
-- `is_titolare() is not true`: una forma che `gesto_del_portiere()` non
-- riconosce, e la prova dei permessi la elencava fra le funzioni senza
-- portiere. Stesso comportamento, forma del resto del gestionale.
-- Idempotente, con verifica finale.
-- =====================================================================

create or replace function registra_controllo_testo(
  p_esito          text,
  p_modello        text default null,
  p_token_domanda  integer default 0,
  p_token_risposta integer default 0
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $funzione$
declare
  v_prezzo costo_modello_ai%rowtype;
  v_costo  numeric := 0;
begin
  if not is_titolare() then
    raise exception 'Solo il titolare puo'' usare l''assistente.';
  end if;

  if p_modello is not null then
    select * into v_prezzo from costo_modello_ai where modello = p_modello;
    if found then
      v_costo := round(
        coalesce(p_token_domanda, 0)::numeric  / 1000000 * v_prezzo.euro_milione_in +
        coalesce(p_token_risposta, 0)::numeric / 1000000 * v_prezzo.euro_milione_out, 5);
    else
      v_costo := null;
    end if;
  end if;

  insert into controlli_testo (esito, modello, token_domanda, token_risposta, costo_euro, creato_da)
  values (p_esito, p_modello, coalesce(p_token_domanda, 0), coalesce(p_token_risposta, 0), v_costo, auth.uid());
end $funzione$;

do $verifica$
begin
  if not public.gesto_del_portiere(pg_get_functiondef('public.registra_controllo_testo(text, text, integer, integer)'::regprocedure)) then
    raise exception 'registra_controllo_testo non ha il portiere riconosciuto.';
  end if;
  if has_function_privilege('anon', 'public.registra_controllo_testo(text, text, integer, integer)'::regprocedure, 'execute') then
    raise exception 'registra_controllo_testo e'' aperta a chi non ha fatto l''accesso.';
  end if;
end
$verifica$;

insert into applied_migrations (version, name)
values ('20261206000002', 'il_portiere_del_controllo_del_testo') on conflict (version) do nothing;
