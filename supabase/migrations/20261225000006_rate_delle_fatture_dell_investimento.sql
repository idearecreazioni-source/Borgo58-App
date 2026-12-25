-- =====================================================================
-- LE FATTURE DELL'INVESTIMENTO SI PAGANO ANCHE A RATE — 25/12/2026
-- =====================================================================
-- Il primo caso: una fattura da 177,50 € pagata con Klarna in 6 rate per
-- 186,04 €. Scelta di Alessio: nel piano e nel costo del progetto conta la
-- FATTURA, una volta sola e subito; le rate sono solo soldi che escono; il
-- costo del finanziamento (8,54 €) resta fuori dal costo del progetto.
--
-- ⚠️ rete-guardie: `paga_fattura_a_rate` perde apposta il rifiuto «questa
--    fattura è segnata come investimento». Ne restano due, più stretti: con
--    una nota di credito (il piano parla in euro di fattura intera, e i conti
--    non tornerebbero) e con un pagamento già registrato su quella fattura
--    (si conterebbe due volte).
--
-- ⚠️ Una rata NON si segna «investimento»: la spesa è la fattura, e segnare
--    anche la rata la conterebbe due volte. Lo rifiuta `guardia_investimento`.

do $controllo$
begin
  if exists (select 1 from cash_movements where pagamento_a_rate_id is not null and e_investimento) then
    raise exception 'C''è già una rata segnata «investimento»: va tolta la spunta prima di applicare, o si conterebbe due volte.';
  end if;
end $controllo$;

-- ---------------------------------------------------------------------
-- 1. Via il rifiuto, e lo speso del piano conta le fatture a rate
-- ---------------------------------------------------------------------
-- Si modifica il corpo VIVO, come nella 20261124000003: ogni pezzo cercato
-- deve esserci una volta sola.
do $modifiche$
declare
  v_def   text;
  v_da    text;
  v_a     text;
  v_inizio integer;
  v_fine   integer;
begin
  perform set_config('request.jwt.claims', null, true);

  -- paga_fattura_a_rate: il blocco `if v_inv.e_investimento … end if;`
  v_def := replace(pg_get_functiondef('public.paga_fattura_a_rate(uuid,jsonb,numeric,text)'::regprocedure), E'\r', '');
  v_inizio := position('if v_inv.e_investimento then' in v_def);
  if v_inizio > 0 then
    v_fine := position('end if;' in substring(v_def from v_inizio));
    if v_fine = 0 or substring(v_def from v_inizio for v_fine) not like '%raise exception%investimento%' then
      raise exception 'paga_fattura_a_rate: il rifiuto dell''investimento non ha la forma attesa.';
    end if;
    execute substring(v_def from 1 for v_inizio - 1)
      || E'if v_inv.e_investimento and da_pagare(v_inv) <> v_inv.amount then\n'
      || E'    raise exception ''Questa fattura dell''''investimento ha una nota di credito: per ora si paga in un colpo solo.'';\n'
      || E'  end if;\n'
      || E'  if v_inv.e_investimento and (\n'
      || E'       exists (select 1 from cash_movements where supplier_invoice_id = p_invoice_id)\n'
      || E'       or exists (select 1 from anticipazioni_socio where supplier_invoice_id = p_invoice_id)) then\n'
      || E'    raise exception ''Su questa fattura dell''''investimento c''''è già un pagamento o un anticipo registrato: a rate si conterebbe due volte.'';\n'
      || E'  end if;'
      || substring(v_def from v_inizio + v_fine - 1 + length('end if;'));
  end if;

  -- piano_speso_per_voce: fra i «pagamenti» entra la fattura pagata a rate.
  -- Sta lì, e quindi non è più «impegnata» né «pagata ma scollegata».
  v_def := replace(pg_get_functiondef('public.piano_speso_per_voce()'::regprocedure), E'\r', '');
  if v_def not like '%pagamenti_a_rate%' then
    v_da := E'where a.e_investimento\n  ),';
    v_a := E'where a.e_investimento\n'
        || E'    union all\n'
        || E'    select c.voce_id, round(c.importo_attribuito * (da_pagare(i) / nullif(i.amount, 0)), 2), i.id\n'
        || E'      from piano_collegamenti c\n'
        || E'      join supplier_invoices i on i.id = c.supplier_invoice_id\n'
        || E'      join pagamenti_a_rate r on r.supplier_invoice_id = i.id\n'
        || E'     where i.e_investimento\n'
        || E'  ),';
    if (length(v_def) - length(replace(v_def, v_da, ''))) / length(v_da) <> 1 then
      raise exception 'piano_speso_per_voce: il punto da modificare non c''è una volta sola.';
    end if;
    execute replace(v_def, v_da, v_a);
  end if;

  -- piano_spese_del_progetto: quanto è già assegnato di una fattura a rate.
  v_def := replace(pg_get_functiondef('public.piano_spese_del_progetto()'::regprocedure), E'\r', '');
  if v_def not like '%r.fonte = ''fattura''%' then
    v_da := 'coalesce((
           select sum(c.importo_attribuito)';
    v_a := 'case when r.fonte = ''fattura'' then coalesce((
           select sum(round(c.importo_attribuito * (da_pagare(i) / nullif(i.amount, 0)), 2))
             from piano_collegamenti c join supplier_invoices i on i.id = c.supplier_invoice_id
            where c.supplier_invoice_id = r.id
         ), 0)::numeric else coalesce((
           select sum(c.importo_attribuito)';
    if (length(v_def) - length(replace(v_def, replace(v_da, E'\r', ''), ''))) / length(replace(v_da, E'\r', '')) <> 1 then
      raise exception 'piano_spese_del_progetto: il punto da modificare non c''è una volta sola.';
    end if;
    v_def := replace(v_def, replace(v_da, E'\r', ''), replace(v_a, E'\r', ''));
    v_da := '), 0)::numeric
    from righe_costo_del_progetto() r';
    v_a := '), 0)::numeric end
    from righe_costo_del_progetto() r';
    if position(replace(v_da, E'\r', '') in v_def) = 0 then
      raise exception 'piano_spese_del_progetto: non trovo la fine del conto «assegnato».';
    end if;
    execute replace(v_def, replace(v_da, E'\r', ''), replace(v_a, E'\r', ''));
  end if;
end $modifiche$;

-- ---------------------------------------------------------------------
-- 2. Il costo del progetto: per soggetto e riga per riga
-- ---------------------------------------------------------------------
create or replace function costo_del_progetto(p_dal date default null, p_al date default null)
returns table (
  entity_id uuid,
  tipo      text,
  soggetto  text,
  quante    integer,
  totale    numeric
)
language plpgsql
stable
security definer
set search_path = 'public', 'pg_temp'
as $fn$
begin
  -- `security definer` gira senza RLS: il portiere va rimesso dentro, e chi
  -- non deve vedere riceve un RIFIUTO, non un elenco vuoto — un elenco vuoto
  -- si leggerebbe «non e'' stato speso niente» (regola del 13/08).
  if not is_titolare() then
    raise exception 'Il costo del progetto e'' riservato al titolare.';
  end if;

  return query
  with fonti as (
    select m.entity_id, m.amount as importo
      from cash_movements m
     where m.e_investimento
       and m.direction = 'uscita'
       and (p_dal is null or m.movement_date >= p_dal)
       and (p_al  is null or m.movement_date <= p_al)
    union all
    -- ⚠️ `pareggiata_il` NON compare: una nota rimborsata resta una spesa
    --    fatta per il progetto, e il rimborso non aggiunge e non toglie
    --    niente. E' cosi' che «prima e dopo il rimborso» e' lo stesso
    --    numero **per costruzione**, invece che per una regola da provare
    --    ogni volta.
    select a.entity_id, a.importo
      from anticipazioni_socio a
     where a.e_investimento
       and (p_dal is null or a.pagata_il >= p_dal)
       and (p_al  is null or a.pagata_il <= p_al)
    union all
    -- La fattura pagata a rate, intera, alla data della prima rata.
    select i.entity_id, da_pagare(i)
      from supplier_invoices i
      join pagamenti_a_rate r on r.supplier_invoice_id = i.id
     cross join lateral (
       select min(m.movement_date) as prima from cash_movements m where m.pagamento_a_rate_id = r.id
     ) q
     where i.e_investimento
       and (p_dal is null or q.prima >= p_dal)
       and (p_al  is null or q.prima <= p_al)
  )
  select e.id,
         e.entity_type::text,
         e.name::text,
         count(*)::integer,
         sum(f.importo)::numeric
    from fonti f
    join entities e on e.id = f.entity_id
   group by e.id, e.entity_type, e.name
   order by e.entity_type::text;
end;
$fn$;
revoke all on function costo_del_progetto(date, date) from public, anon, authenticated;
grant execute on function costo_del_progetto(date, date) to authenticated;

create or replace function righe_costo_del_progetto(p_dal date default null, p_al date default null)
returns table (
  id            uuid,
  fonte         text,
  data          date,
  entity_id     uuid,
  tipo          text,
  soggetto      text,
  causale       text,
  mezzo         text,
  fondi         text,
  descrizione   text,
  nota          text,
  fattura       text,
  rimborso      text,
  importo       numeric
)
language plpgsql
stable
security definer
set search_path = 'public', 'pg_temp'
as $fn$
begin
  if not is_titolare() then
    raise exception 'Il costo del progetto e'' riservato al titolare.';
  end if;

  -- ⚠️ `mezzo` E `fondi` SONO DUE VOCABOLARI DIVERSI e restano in due
  --    colonne diverse. `mezzo` vale `cassa`/`banca` — da dove escono i
  --    soldi **della societa'**; `fondi` vale `contanti`/`conto_personale` —
  --    con quali soldi **suoi** ha anticipato. Infilare gli uni negli altri
  --    produrrebbe un vocabolario finto, che e' il difetto misurato il
  --    17/08 sul mezzo di pagamento della lista della spesa.
  return query
  select m.id,
         'prima_nota'::text,
         m.movement_date,
         e.id,
         e.entity_type::text,
         e.name::text,
         c.label::text,
         m.mezzo::text,
         null::text,
         m.business_purpose::text,
         m.note::text,
         null::text,
         null::text,
         m.amount::numeric
    from cash_movements m
    join entities e on e.id = m.entity_id
    left join cash_causali c on c.id = m.causale_id
   where m.e_investimento
     and m.direction = 'uscita'
     and (p_dal is null or m.movement_date >= p_dal)
     and (p_al  is null or m.movement_date <= p_al)

  union all

  select a.id,
         'anticipazione'::text,
         a.pagata_il,
         e2.id,
         e2.entity_type::text,
         e2.name::text,
         t.etichetta::text,
         null::text,
         a.fondi::text,
         -- ⚠️ Nessuna «descrizione»: su una nota il posto dove si dice in
         --    cosa e' il **motivo** (il tag, qui sopra) piu' la nota.
         --    `documento_riferimento` e' il riferimento di un documento, non
         --    una descrizione, e metterlo li' sarebbe scrivere una cosa al
         --    posto di un'altra.
         null::text,
         a.nota::text,
         -- La fattura collegata, coi dati che esistono gia': numero e
         -- fornitore. Serve a far vedere il caso, non a nasconderlo.
         (case when a.supplier_invoice_id is null then null
               else 'Fattura ' || coalesce(nullif(i.invoice_number, ''), '(senza numero)')
                    || coalesce(' — ' || s.name, '') end)::text,
         (case when a.pareggiata_il is null then 'da rimborsare'
               else 'rimborsata il ' || to_char(a.pareggiata_il, 'DD/MM/YYYY') end)::text,
         a.importo::numeric
    from anticipazioni_socio a
    join entities e2 on e2.id = a.entity_id
    join tag_anticipazioni t on t.id = a.tag_id
    left join supplier_invoices i on i.id = a.supplier_invoice_id
    left join suppliers s on s.id = i.supplier_id
   where a.e_investimento
     and (p_dal is null or a.pagata_il >= p_dal)
     and (p_al  is null or a.pagata_il <= p_al)

  union all

  -- La fattura pagata a rate: la riga è la fattura, col suo identificativo.
  select f.id,
         'fattura'::text,
         q.prima,
         e3.id,
         e3.entity_type::text,
         e3.name::text,
         'Fattura pagata a rate'::text,
         'banca'::text,
         null::text,
         coalesce(fo.name, 'Fornitore')::text,
         (case when r.costo_extra > 0
               then 'Costo delle rate ' || euro(r.costo_extra) || ' non compreso' end)::text,
         ('Fattura ' || coalesce(nullif(f.invoice_number, ''), '(senza numero)')
            || coalesce(' — ' || fo.name, ''))::text,
         null::text,
         da_pagare(f)::numeric
    from supplier_invoices f
    join pagamenti_a_rate r on r.supplier_invoice_id = f.id
    join entities e3 on e3.id = f.entity_id
    left join suppliers fo on fo.id = f.supplier_id
   cross join lateral (
     select min(m.movement_date) as prima from cash_movements m where m.pagamento_a_rate_id = r.id
   ) q
   where f.e_investimento
     and (p_dal is null or q.prima >= p_dal)
     and (p_al  is null or q.prima <= p_al)

  -- ⚠️ L'ORDINE E' DETERMINATO FINO ALL'ULTIMO CRITERIO, e serve alla
  --    paginazione: nel taglio fra una pagina e l'altra, un ordinamento
  --    ambiguo farebbe sparire una riga e comparire due volte un'altra
  --    (lezione del 16/08). Con due fonti il criterio di mezzo e' la fonte
  --    stessa, e l'ultimo resta l'identificativo.
   order by 3 desc, 2, 1;
end;
$fn$;
revoke all on function righe_costo_del_progetto(date, date) from public, anon, authenticated;
grant execute on function righe_costo_del_progetto(date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Una rata non si segna «investimento»
-- ---------------------------------------------------------------------
do $guardia$
declare
  v_def text;
  v_da  constant text := 'if new.causale_id is not null then';
begin
  v_def := replace(pg_get_functiondef('public.guardia_investimento()'::regprocedure), E'\r', '');
  if v_def like '%pagamento_a_rate_id%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_da, ''))) / length(v_da) <> 1 then
    raise exception 'guardia_investimento: il punto da modificare non c''è una volta sola.';
  end if;
  execute replace(v_def, v_da,
       E'if new.pagamento_a_rate_id is not null then\n'
    || E'    raise exception ''Questa è una rata di una fattura pagata a rate: nel costo del progetto conta già la fattura, segnare la rata la conterebbe due volte. Se manca, segna «investimento» sulla fattura.'';\n'
    || E'  end if;\n\n  ' || v_da);
end $guardia$;

-- ---------------------------------------------------------------------
-- 4. Verifica: provata e annullata
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_srls     uuid;
  v_forn     uuid;
  v_voce     uuid;
  v_fat      uuid;
  v_rata     uuid;
  v_rate     jsonb;
  v_speso    numeric;
  v_imp      numeric;
  v_n        integer;
  v_prima    numeric;
  v_dopo     numeric;
  v_ass      numeric;
  v_rifiuto  boolean := false;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  select id into v_srls from entities where entity_type = 'srls' limit 1;
  if v_titolare is null or v_srls is null then raise exception 'VERIFICA: servono un titolare e Borgo 58.'; end if;

  begin
    insert into suppliers (entity_id, name) values (v_srls, 'ZZ fornitore rate investimento') returning id into v_forn;
    insert into supplier_invoices (entity_id, supplier_id, invoice_number, invoice_date, amount, e_investimento)
    values (v_srls, v_forn, 'ZZ-RI-1', current_date, 177.50, true) returning id into v_fat;

    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    set local role authenticated;

    insert into piano_voci (gruppo, descrizione, importo_ivato) values ('A', 'ZZ voce rate', 200.00) returning id into v_voce;
    insert into piano_collegamenti (voce_id, supplier_invoice_id, importo_attribuito) values (v_voce, v_fat, 177.50);
    select coalesce(sum(totale), 0) into v_prima from costo_del_progetto(null, null);

    select jsonb_agg(jsonb_build_object('data', (current_date + (g - 1) * 30), 'importo', case when g = 6 then 30.99 else 31.01 end))
      into v_rate from generate_series(1, 6) g;
    perform paga_fattura_a_rate(v_fat, v_rate, 8.54, 'Klarna');

    select speso, impegnato, fatture_pagate_scollegate into v_speso, v_imp, v_n from piano_speso_per_voce() where voce_id = v_voce;
    if v_speso <> 177.50 or v_imp <> 0 or v_n <> 0 then
      raise exception 'VERIFICA (1): attesi 177,50 spesi, 0 impegnati, 0 scollegate; ci sono %, %, %.', v_speso, v_imp, v_n;
    end if;
    select coalesce(sum(totale), 0) into v_dopo from costo_del_progetto(null, null);
    if v_dopo - v_prima <> 177.50 then
      raise exception 'VERIFICA (2): il costo del progetto doveva salire di 177,50, è salito di %.', v_dopo - v_prima;
    end if;
    select assegnato into v_ass from piano_spese_del_progetto() where id = v_fat and fonte = 'fattura';
    if v_ass is distinct from 177.50 then
      raise exception 'VERIFICA (3): la fattura a rate doveva essere assegnata per 177,50, risulta %.', v_ass;
    end if;

    select id into v_rata from cash_movements
     where pagamento_a_rate_id = (select id from pagamenti_a_rate where supplier_invoice_id = v_fat) limit 1;
    begin
      update cash_movements set e_investimento = true where id = v_rata;
    exception when raise_exception then v_rifiuto := sqlerrm like '%due volte%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (4): una rata si è lasciata segnare «investimento».'; end if;

    perform annulla_pagamento_fattura(v_fat);
    select speso, impegnato into v_speso, v_imp from piano_speso_per_voce() where voce_id = v_voce;
    if v_speso <> 0 or v_imp <> 177.50 then
      raise exception 'VERIFICA (5): annullato il pagamento dovevano tornare 177,50 impegnati, ci sono % spesi e % impegnati.', v_speso, v_imp;
    end if;

    insert into cash_movements (entity_id, direction, amount, movement_date, causale_id, mezzo, business_purpose, supplier_invoice_id)
    values (v_srls, 'uscita', 50.00, current_date,
            (select id from cash_causali where kind = 'uscita' and active and not di_sistema order by created_at limit 1),
            'cassa', 'ZZ acconto della verifica', v_fat);
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, v_rate, 8.54, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%due volte%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (6): rate accettate su una fattura dell''investimento con un acconto già registrato.'; end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  reset role;
  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica delle rate dell''investimento');
  raise notice 'Fatto: le fatture dell''investimento si pagano a rate; il piano e il costo del progetto contano la fattura una volta sola; una rata non si segna investimento. Provato e annullato.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261225000006', 'rate_delle_fatture_dell_investimento')
on conflict (version) do nothing;
