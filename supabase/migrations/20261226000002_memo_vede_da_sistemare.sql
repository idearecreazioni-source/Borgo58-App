-- MEMO legge «Da sistemare» e il materiale ritirato (26/12/2026).
--
-- Due viste in più per la lettura libera, con le stesse regole delle altre: solo `memo_lettore`, la porta resta del
-- titolare. Sono sola lettura. Fuori restano la foto (solo se c'è), la chiave, chi ha scritto e gli id.

create or replace view memo_lettura.memo_v_da_sistemare with (security_invoker = false) as
select s.id                                                           as riga_id,
       (s.creata_il at time zone 'Europe/Rome')::date                 as data,
       s.testo                                                        as testo,
       s.stato                                                        as stato,
       (s.foto_path is not null)                                      as ha_foto,
       exists (select 1 from public.materiali_ritirati m where m.da_sistemare_id = s.id) as e_materiale_ritirato
  from public.da_sistemare s;
comment on view memo_lettura.memo_v_da_sistemare is
  'I promemoria di «Da sistemare» (presi al volo), uno per riga. stato: aperta, sistemata, ignorata. Non sono contabilita''.';
comment on column memo_lettura.memo_v_da_sistemare.data is 'memo:data';

create or replace view memo_lettura.memo_v_materiali_ritirati with (security_invoker = false) as
select m.id                                        as riga_id,
       m.data                                      as data,
       m.descrizione                               as descrizione,
       m.importo_ivato                             as valore_iva_compresa,
       v.gruppo                                    as gruppo_del_piano,
       case when madre.id is null then v.descrizione
            else madre.descrizione || ' > ' || v.descrizione end as voce_del_piano,
       (m.fattura_id is not null)                  as fatturato,
       f.invoice_number                            as numero_fattura,
       f.invoice_date                              as data_fattura,
       fo.name                                     as fornitore_della_fattura
  from public.materiali_ritirati m
  left join public.piano_voci v on v.id = m.piano_voce_id
  left join public.piano_voci madre on madre.id = v.madre_id
  left join public.supplier_invoices f on f.id = m.fattura_id
  left join public.suppliers fo on fo.id = f.supplier_id;
comment on view memo_lettura.memo_v_materiali_ritirati is
  'Il materiale ritirato a nome dell''impresa. NON e'' speso ne'' un costo: il costo e'' solo la fattura finale. fatturato = false vuol dire ancora da fatturare. valore vuoto = non si sa.';
comment on column memo_lettura.memo_v_materiali_ritirati.data is 'memo:data';

-- i permessi come nella L1: solo memo_lettore, niente per nessun altro
do $permessi$
declare v record;
begin
  for v in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'memo_lettura' and c.relkind = 'v' loop
    execute format('revoke all on memo_lettura.%I from public, anon, authenticated, service_role', v.relname);
    execute format('grant select on memo_lettura.%I to memo_lettore', v.relname);
  end loop;
end $permessi$;

-- ---------------------------------------------------------------------
-- Verifica: si prova e si annulla
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_tit  uuid;
  v_prom uuid;
  v_r    jsonb;
  v_cat  jsonb;
  v_oggi date := oggi_a_roma();
begin
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then
    raise exception 'VERIFICA: serve un titolare in user_roles.';
  end if;

  begin  -- <<< la sotto-transazione che verrà annullata
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

    v_cat := public.memo_catalogo();
    if (v_cat -> 'viste' -> 'da_sistemare' ->> 'colonna_data') is distinct from 'data'
       or (v_cat -> 'viste' -> 'materiali_ritirati' ->> 'colonna_data') is distinct from 'data' then
      raise exception 'VERIFICA (1): le due viste nuove non sono nel catalogo con la loro data.'; end if;
    if (v_cat -> 'viste' -> 'da_sistemare' -> 'colonne') ?| array['chiave', 'foto_path', 'creata_da'] then
      raise exception 'VERIFICA (1): la vista mostra una colonna riservata.'; end if;

    v_prom := annota_da_sistemare(gen_random_uuid(), 'ZZ verifica memo cemento', false);
    perform registra_materiale_ritirato(v_prom, v_oggi, 'ZZ verifica memo cemento', 100, null);

    v_r := public.memo_interroga(jsonb_build_object('vista', 'da_sistemare', 'dal', v_oggi, 'al', v_oggi,
             'filtri', jsonb_build_array(jsonb_build_object('colonna', 'testo', 'op', 'contiene', 'valore', 'ZZ verifica memo'))));
    reset role;
    if (v_r ->> 'quante')::integer is distinct from 1 or (v_r -> 'righe' -> 0 ->> 'e_materiale_ritirato') is distinct from 'true' then
      raise exception 'VERIFICA (2): la porta non legge il promemoria: %', v_r; end if;

    v_r := public.memo_interroga(jsonb_build_object('vista', 'materiali_ritirati', 'dal', v_oggi, 'al', v_oggi,
             'filtri', jsonb_build_array(jsonb_build_object('colonna', 'descrizione', 'op', 'contiene', 'valore', 'ZZ verifica memo'))));
    reset role;
    if (v_r ->> 'quante')::integer is distinct from 1 or (v_r -> 'righe' -> 0 ->> 'fatturato') is distinct from 'false' then
      raise exception 'VERIFICA (3): la porta non legge il materiale: %', v_r; end if;

    set local role memo_lettore;
    begin
      perform 1 from public.da_sistemare limit 1;
      reset role;
      raise exception 'VERIFICA (4): memo_lettore ha letto la tabella.';
    exception when insufficient_privilege then
      reset role;
    end;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    reset role;
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica delle viste di MEMO su Da sistemare');
  raise notice 'verifica: MEMO legge Da sistemare e il materiale ritirato, sola lettura, zero residui';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261226000002', 'memo_vede_da_sistemare')
on conflict (version) do nothing;
