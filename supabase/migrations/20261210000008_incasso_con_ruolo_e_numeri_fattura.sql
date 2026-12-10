-- Revisione del 9/12, bassi 17 e 28.
--  17) Chiudere un conto pagato chiede un ruolo nel locale, non solo l'accesso (come «chiudi in seguito»).
--  28) «FT-1/2» e «FT-12» non sono piu' lo stesso numero: il separatore fra due cifre conta.
--      Il confronto diventa piu' fine di prima, quindi nessuna fattura gia' scritta puo' scontrarsi.

do $ruolo$
declare
  v_f record;
  v_def text;
  v_ancora text := 'raise exception ''Operazione consentita solo a un utente autenticato'';
  end if;';
begin
  for v_f in select oid, proname from pg_proc
              where pronamespace = 'public'::regnamespace
                and proname in ('close_order_paid', 'close_order_as_discount_gift')
  loop
    v_def := replace(pg_get_functiondef(v_f.oid), E'\r', '');
    if position('from user_roles where user_id = auth.uid()' in v_def) > 0 then continue; end if;
    if (length(v_def) - length(replace(v_def, v_ancora, ''))) / length(v_ancora) <> 1 then
      raise exception '% non ha l''aggancio atteso, confronta il corpo vivo.', v_f.proname;
    end if;
    execute replace(v_def, v_ancora, v_ancora || '
  if not exists (select 1 from user_roles where user_id = auth.uid()) then
    raise exception ''Solo chi ha un ruolo nel locale chiude un conto.'';
  end if;');
  end loop;
end $ruolo$;

drop index if exists uq_supplier_invoices_fornitore_numero_data;
create unique index uq_supplier_invoices_fornitore_numero_data
  on supplier_invoices (supplier_id, invoice_date, (regexp_replace(regexp_replace(translate(upper(coalesce(invoice_number, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g')))
  where regexp_replace(regexp_replace(translate(upper(coalesce(invoice_number, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g') <> '';

do $confronto$
declare
  v_def text := replace(pg_get_functiondef('public.supplier_invoices_no_doppione()'::regprocedure), E'\r', '');
  v_num text := $a$regexp_replace(upper(coalesce(new.invoice_number, '')), '[^A-Z0-9]', '', 'g')$a$;
  v_si  text := $a$regexp_replace(upper(coalesce(si.invoice_number, '')), '[^A-Z0-9]', '', 'g')$a$;
begin
  if position('translate(upper(' in v_def) > 0 then return; end if;
  if position(v_num in v_def) = 0 or position(v_si in v_def) = 0 then
    raise exception 'supplier_invoices_no_doppione non ha l''aggancio atteso, confronta il corpo vivo.';
  end if;
  execute replace(replace(v_def, v_num, $a$regexp_replace(regexp_replace(translate(upper(coalesce(new.invoice_number, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g')$a$), v_si, $a$regexp_replace(regexp_replace(translate(upper(coalesce(si.invoice_number, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g')$a$);
end $confronto$;

-- La stessa regola per le fatture caricate dal file (e dalla posta).
do $elettronica$
declare
  v_def text := replace(pg_get_functiondef((select oid from pg_proc where pronamespace = 'public'::regnamespace and proname = 'registra_fattura_elettronica')), E'\r', '');
  v_si  text := $a$regexp_replace(upper(coalesce(si.invoice_number, '')), '[^A-Z0-9]', '', 'g')$a$;
  v_num text := $a$regexp_replace(upper(v_numero), '[^A-Z0-9]', '', 'g')$a$;
begin
  if position('translate(upper(' in v_def) > 0 then return; end if;
  if position(v_si in v_def) = 0 or position(v_num in v_def) = 0 then
    raise exception 'registra_fattura_elettronica non ha l''aggancio atteso, confronta il corpo vivo.';
  end if;
  execute replace(replace(v_def, v_si, $a$regexp_replace(regexp_replace(translate(upper(coalesce(si.invoice_number, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g')$a$), v_num, $a$regexp_replace(regexp_replace(translate(upper(coalesce(v_numero, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g')$a$);
end $elettronica$;

do $verifica$
declare
  v_r record;
begin
  for v_r in
    select * from (values ('FT-1/2', 'FT-12', false), ('FT 12', 'ft-12', true), ('FT12', 'FT-12', true), ('1/2025', '12025', false)) as c(a, b, uguali)
  loop
    if (regexp_replace(regexp_replace(translate(upper(coalesce(v_r.a, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g') = regexp_replace(regexp_replace(translate(upper(coalesce(v_r.b, '')), '#', '-'), '([0-9])[^A-Z0-9]+(?=[0-9])', '\1#', 'g'), '[^A-Z0-9#]', '', 'g')) is distinct from v_r.uguali then
      raise exception 'VERIFICA: «%» e «%» confrontati male.', v_r.a, v_r.b;
    end if;
  end loop;
  if pg_get_functiondef('public.supplier_invoices_no_doppione()'::regprocedure) not like '%translate(upper(%' then
    raise exception 'VERIFICA: il controllo dei doppioni e'' rimasto quello vecchio.';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('close_order_paid', 'close_order_as_discount_gift')
        and prosrc like '%from user_roles where user_id = auth.uid()%') <> 2 then
    raise exception 'VERIFICA: manca il controllo del ruolo.';
  end if;
  if (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'registra_fattura_elettronica') not like '%translate(upper(%' then
    raise exception 'VERIFICA: le fatture dal file usano la regola vecchia.';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  begin
    perform close_order_paid(gen_random_uuid(), 'contante');
    raise exception 'VERIFICA: chiuso senza ruolo.';
  exception when others then
    if sqlerrm not like '%ruolo nel locale%' then raise; end if;
  end;
  perform set_config('request.jwt.claims', null, true);
end $verifica$;

insert into applied_migrations (version, name)
values ('20261210000008', 'incasso_con_ruolo_e_numeri_fattura')
on conflict do nothing;
