-- =====================================================================
-- Una fattura pagata a rate (Klarna con la carta aziendale)
-- =====================================================================
-- Caso vero: fattura DEGHI 862639, 177,50 €. La paga Klarna al fornitore;
-- la società rimborsa Klarna in 6 rate per 186,04 € in tutto (8,54 € di
-- costo Klarna). Alessio ha detto (24/12/2026): «capiterà spesso, voglio
-- che nel gestionale sia prevista questa eventualità».
--
-- Prima di oggi la fattura si pagava in un colpo solo (`pay_supplier_invoice`)
-- e l'abbinamento con la banca voleva un importo identico: le rate non si
-- abbinavano a niente.
--
-- LA REGOLA, in quattro punti (quelli chiesti da Alessio):
--   1. OGNI RATA È UN'USCITA DI PRIMA NOTA con la sua data e il suo
--      importo, mezzo banca. Si abbina all'addebito della banca con lo
--      stesso strumento di sempre (`abbina_movimento_banca`), senza
--      toccarlo: è un movimento come un altro, con l'importo identico.
--   2. IL SALDO SCENDE QUANDO I SOLDI ESCONO: i saldi contano solo i
--      movimenti fino a oggi (decisione del 17/08), quindi una rata datata
--      fra un mese non abbassa il saldo di oggi.
--   3. LE RATE FUTURE SONO USCITE ATTESE: `movimenti_attesi` legge già le
--      uscite di prima nota datate nel futuro. Nessuna riga in più.
--   4. NIENTE DOPPI CONTEGGI: la fattura NON scrive il suo solito
--      movimento da 177,50. Le uscite sono SOLO le rate, e sommano
--      fattura + costo extra (177,50 + 8,54 = 186,04). La spesa è quella
--      una volta sola; le rate sono il modo in cui i soldi escono.
--
-- ⚠️ La somma delle rate è un vincolo, non un augurio: il database rifiuta
--    un piano le cui rate non fanno «quanto resta da pagare + costo extra».
-- ⚠️ `pay_supplier_invoice` NON cambia: il pagamento in un colpo solo resta
--    com'è. Il pagamento a rate è una funzione sua.
-- ⚠️ Questa migrazione non tocca nessun dato esistente. La Deghi che
--    Alessio ha già registrato a mano resta com'è.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Il piano: una riga per fattura pagata a rate
-- ---------------------------------------------------------------------
create table if not exists pagamenti_a_rate (
  id                  uuid primary key default gen_random_uuid(),
  entity_id           uuid not null references entities(id) on delete restrict,
  -- ⚠️ `restrict`: una fattura pagata a rate non si cancella finché il piano
  -- c'è. Si annulla prima il pagamento, che toglie anche le rate.
  supplier_invoice_id uuid not null unique references supplier_invoices(id) on delete restrict,
  -- Il costo di chi ha anticipato (Klarna): sta DENTRO le rate, non sopra.
  costo_extra         numeric(14,2) not null default 0 check (costo_extra >= 0),
  -- Chi ha anticipato, a parole: «Klarna». Serve a leggere la riga, non a calcolare.
  finanziatore        text,
  created_at          timestamptz not null default now()
);

comment on table pagamenti_a_rate is
  'Una fattura fornitore pagata a rate (24/12/2026): ha pagato un finanziatore (es. Klarna) e la societa'' lo rimborsa a rate. Le rate sono uscite di prima nota (cash_movements.pagamento_a_rate_id) e sommano fattura + costo extra: la spesa e'' contata una volta sola.';
comment on column pagamenti_a_rate.costo_extra is
  'Il costo del finanziamento (es. 8,54 € di Klarna). Compreso nelle rate: fattura + costo extra = somma delle rate.';

alter table pagamenti_a_rate enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                   and tablename = 'pagamenti_a_rate' and policyname = 'pagamenti_a_rate_titolare') then
    create policy pagamenti_a_rate_titolare on pagamenti_a_rate
      for all using ((select is_titolare())) with check ((select is_titolare()));
  end if;
end $$;
revoke all on table pagamenti_a_rate from public, anon;

-- Il legame fra una rata e il suo piano. `supplier_invoice_id` resta VUOTO
-- sulle rate apposta: l'indice «una fattura, un movimento» (13/08) vale per
-- il pagamento in un colpo solo, e una fattura a rate ha più movimenti.
alter table cash_movements
  add column if not exists pagamento_a_rate_id uuid references pagamenti_a_rate(id) on delete restrict;

comment on column cash_movements.pagamento_a_rate_id is
  'Se questa uscita e'' una rata di una fattura pagata a rate, il piano a cui appartiene (24/12/2026).';

create index if not exists idx_cash_movements_rata
  on cash_movements (pagamento_a_rate_id) where pagamento_a_rate_id is not null;

-- ---------------------------------------------------------------------
-- 2. «a_rate» è un modo con cui una fattura risulta pagata
-- ---------------------------------------------------------------------
-- ⚠️ Come «anticipo» (01/11): lo scrive SOLO `paga_fattura_a_rate`, non sta
-- nel menu «Come paghi». `pay_supplier_invoice` ha il suo elenco, che NON
-- si allarga: pagare «a rate» dal menu del pagamento secco vorrebbe dire
-- una fattura pagata senza rate.
alter table supplier_invoices drop constraint if exists supplier_invoices_payment_method_check;
alter table supplier_invoices add constraint supplier_invoices_payment_method_check
  check (payment_method = any (array['contante', 'bonifico', 'carta', 'assegno', 'anticipo', 'a_rate']));

-- ---------------------------------------------------------------------
-- 3. Pagare a rate: la fattura e le sue rate, insieme
-- ---------------------------------------------------------------------
-- p_rate: [{"data": "2026-12-24", "importo": 31.00}, ...]
create or replace function paga_fattura_a_rate(
  p_invoice_id   uuid,
  p_rate         jsonb,
  p_costo_extra  numeric default 0,
  p_finanziatore text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_inv        supplier_invoices%rowtype;
  v_fornitore  text;
  v_extra      numeric := coalesce(p_costo_extra, 0);
  v_dovuto     numeric;
  v_somma      numeric := 0;
  v_n          integer;
  v_i          integer := 0;
  v_piano      uuid;
  v_fin        text := nullif(btrim(coalesce(p_finanziatore, '')), '');
  r            record;
begin
  if not is_titolare() then
    raise exception 'Solo il titolare puo'' registrare un pagamento';
  end if;
  if v_extra < 0 or v_extra <> round(v_extra, 2) then
    raise exception 'Il costo extra deve essere un importo in euro e centesimi, zero o piu''.';
  end if;
  if p_rate is null or jsonb_typeof(p_rate) <> 'array' then
    raise exception 'Mancano le rate.';
  end if;
  v_n := jsonb_array_length(p_rate);
  if v_n < 2 or v_n > 60 then
    raise exception 'Un pagamento a rate ha da 2 a 60 rate: qui ce ne sono %. Per una rata sola usa il pagamento normale.', v_n;
  end if;

  select * into v_inv from supplier_invoices where id = p_invoice_id for update;
  if v_inv.id is null then
    raise exception 'Fattura non trovata';
  end if;
  if v_inv.status = 'pagata' then
    raise exception 'Questa fattura risulta gia'' pagata';
  end if;

  v_dovuto := da_pagare(v_inv);
  if v_dovuto <= 0 then
    raise exception 'Questa fattura e'' gia'' coperta da note di credito: non c''e'' niente da pagare a rate.';
  end if;

  -- Ogni rata: una data e un importo positivo in euro e centesimi.
  for r in select x from jsonb_array_elements(p_rate) as t(x) loop
    if (r.x->>'data') is null or (r.x->>'importo') is null then
      raise exception 'Ogni rata ha una data e un importo.';
    end if;
    if (r.x->>'importo')::numeric <= 0 or (r.x->>'importo')::numeric <> round((r.x->>'importo')::numeric, 2) then
      raise exception 'Ogni rata deve valere piu'' di zero, in euro e centesimi.';
    end if;
    v_somma := v_somma + (r.x->>'importo')::numeric;
  end loop;

  if v_somma <> v_dovuto + v_extra then
    raise exception 'Le rate non tornano: fanno % e dovrebbero fare % (fattura % + costo extra %).',
      euro(v_somma), euro(v_dovuto + v_extra), euro(v_dovuto), euro(v_extra);
  end if;

  update supplier_invoices
     set status = 'pagata', paid_at = now(), payment_method = 'a_rate'
   where id = p_invoice_id;

  if v_inv.task_id is not null then
    update tasks set status = 'completato' where id = v_inv.task_id;
  end if;

  select name into v_fornitore from suppliers where id = v_inv.supplier_id;

  insert into pagamenti_a_rate (entity_id, supplier_invoice_id, costo_extra, finanziatore)
  values (v_inv.entity_id, p_invoice_id, v_extra, v_fin)
  returning id into v_piano;

  -- LE RATE. Mezzo banca, documento «fattura»; la data e' quella in cui
  -- usciranno i soldi (i saldi contano solo fino a oggi).
  for r in
    select (x->>'data')::date as data, (x->>'importo')::numeric as importo
      from jsonb_array_elements(p_rate) as t(x)
     order by 1
  loop
    v_i := v_i + 1;
    insert into cash_movements (
      entity_id, direction, amount, movement_date, mezzo,
      tipo_documento, document_reference, business_purpose,
      pagamento_a_rate_id
    ) values (
      v_inv.entity_id, 'uscita', r.importo, r.data, 'banca',
      'fattura',
      coalesce(nullif(v_inv.document_reference, ''), v_inv.invoice_number),
      'Rata ' || v_i || ' di ' || v_n || ' fattura ' || coalesce(v_inv.invoice_number, '')
        || coalesce(' — ' || v_fornitore, '')
        || coalesce(' (' || v_fin || ')', ''),
      v_piano
    );
  end loop;

  return p_invoice_id;
end;
$funzione$;

comment on function paga_fattura_a_rate(uuid, jsonb, numeric, text) is
  'Segna pagata una fattura fornitore PAGATA A RATE (es. Klarna) e scrive le sue rate in prima nota, in una transazione sola (24/12/2026). Le rate sommano fattura + costo extra; la fattura NON scrive il suo movimento unico: la spesa e'' contata una volta sola.';

revoke all on function paga_fattura_a_rate(uuid, jsonb, numeric, text) from public, anon, authenticated;
grant execute on function paga_fattura_a_rate(uuid, jsonb, numeric, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Annullare il pagamento a rate: via le rate, riapre la fattura
-- ---------------------------------------------------------------------
-- ⚠️ RIPRESA DA `20261101000001` (ultima versione), con un solo ramo nuovo:
-- il pagamento a rate. Se una rata e' gia' abbinata a un movimento della
-- banca NON si annulla: l'uscita e' avvenuta davvero, e cancellarla farebbe
-- sparire un addebito vero dalla prima nota.
create or replace function annulla_pagamento_fattura(p_invoice_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_inv   supplier_invoices%rowtype;
  v_mov   uuid;
  v_piano uuid;
begin
  if not is_titolare() then
    raise exception 'Solo il titolare puo'' annullare un pagamento';
  end if;

  select * into v_inv from supplier_invoices where id = p_invoice_id for update;
  if v_inv.id is null then
    raise exception 'Fattura non trovata';
  end if;
  if v_inv.status <> 'pagata' then
    raise exception 'Questa fattura non risulta pagata: non c''e'' nessun pagamento da annullare.';
  end if;
  if v_inv.payment_method = 'anticipo' then
    raise exception
      'Questa fattura risulta pagata con un anticipo tuo: non c''e'' nessuna uscita da annullare. Per riaprirla elimina la nota in «Anticipo da rimborsarmi» (se l''hai gia'' rimborsata, annulla prima il rimborso).';
  end if;

  if v_inv.payment_method = 'a_rate' then
    select id into v_piano from pagamenti_a_rate where supplier_invoice_id = p_invoice_id;
    if exists (
         select 1 from cash_movements m
           join movimenti_banca b on b.cash_movement_id = m.id
          where m.pagamento_a_rate_id = v_piano) then
      raise exception
        'Almeno una rata di questa fattura e'' gia'' abbinata a un movimento della banca: i soldi sono usciti davvero. Scollega prima l''abbinamento in Banca.';
    end if;
    delete from cash_movements where pagamento_a_rate_id = v_piano;
    delete from pagamenti_a_rate where id = v_piano;
  end if;

  update supplier_invoices
     set status = 'da_pagare', paid_at = null, payment_method = null
   where id = p_invoice_id;

  if v_inv.task_id is not null then
    update tasks set status = 'da_fare' where id = v_inv.task_id;
  end if;

  delete from note_credito_utilizzi u
   where u.fattura_id = p_invoice_id
     and coalesce((select n.fattura_id from note_credito n where n.id = u.nota_id), '00000000-0000-0000-0000-000000000000'::uuid)
         is distinct from p_invoice_id;

  select id into v_mov from cash_movements where supplier_invoice_id = p_invoice_id;
  if v_mov is not null then
    update cash_movements set supplier_invoice_id = null where id = v_mov;
    delete from cash_movements where id = v_mov;
  end if;

  return p_invoice_id;
end;
$funzione$;

revoke all on function annulla_pagamento_fattura(uuid) from public, anon, authenticated;
grant execute on function annulla_pagamento_fattura(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. La quadratura dei pagamenti conosce le rate
-- ---------------------------------------------------------------------
-- ⚠️ RIPRESA DA `20261101000001` (ultima versione). Tre cose:
--   (a) una fattura pagata a rate ha le sue rate, non un movimento solo:
--       non e' «pagata senza movimento»;
--   (d) ma se le rate NON sommano piu' fattura + costo extra (una rata
--       cancellata o cambiata a mano in prima nota) e' un guasto: si segnala;
--   (e) le rate non sono «uscite con documento fattura senza fattura».
create or replace function public.quadratura_pagamenti(p_dal date default null::date, p_al date default null::date)
 returns table(genere text, quando date, importo numeric, descrizione text, perche text)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not is_titolare() then
    raise exception 'Solo il titolare puo'' vedere la quadratura dei pagamenti';
  end if;

  return query
  select 'fattura_senza_movimento'::text,
         (v_inv.paid_at at time zone 'Europe/Rome')::date,
         v_inv.amount,
         'Fattura ' || coalesce(v_inv.invoice_number, '(senza numero)')
           || coalesce(' — ' || s.name, ''),
         'Risulta pagata, ma in prima nota non c''e'' nessuna uscita collegata.'
    from supplier_invoices v_inv
    left join suppliers s on s.id = v_inv.supplier_id
   where v_inv.status = 'pagata'
     and da_pagare(v_inv) > 0
     -- (a) pagata con un anticipo: nessuna uscita, per costruzione.
     and v_inv.payment_method is distinct from 'anticipo'
     -- (a) pagata a rate: le uscite ci sono, sono le rate (controllate in (d)).
     and v_inv.payment_method is distinct from 'a_rate'
     and not exists (select 1 from cash_movements m where m.supplier_invoice_id = v_inv.id)
     and (p_dal is null or (v_inv.paid_at at time zone 'Europe/Rome')::date >= p_dal)
     and (p_al  is null or (v_inv.paid_at at time zone 'Europe/Rome')::date <= p_al)

  union all

  -- (b) «pagata con l'anticipo» ma senza la nota che la giustifica.
  select 'anticipo_senza_nota'::text,
         (v_inv.paid_at at time zone 'Europe/Rome')::date,
         v_inv.amount,
         'Fattura ' || coalesce(v_inv.invoice_number, '(senza numero)')
           || coalesce(' — ' || s.name, ''),
         'Risulta pagata con un anticipo, ma nessuna nota «Anticipo da rimborsarmi» e'' collegata.'
    from supplier_invoices v_inv
    left join suppliers s on s.id = v_inv.supplier_id
   where v_inv.status = 'pagata'
     and v_inv.payment_method = 'anticipo'
     and not exists (select 1 from anticipazioni_socio a where a.supplier_invoice_id = v_inv.id)
     and (p_dal is null or (v_inv.paid_at at time zone 'Europe/Rome')::date >= p_dal)
     and (p_al  is null or (v_inv.paid_at at time zone 'Europe/Rome')::date <= p_al)

  union all

  -- (c) pagata con l'anticipo E con un'uscita in prima nota: due volte.
  select 'anticipo_e_uscita'::text,
         m.movement_date,
         m.amount,
         'Fattura ' || coalesce(v_inv.invoice_number, '(senza numero)')
           || coalesce(' — ' || s.name, ''),
         'Risulta pagata con un anticipo e in prima nota c''e'' anche un''uscita che la paga: la spesa e'' contata due volte.'
    from supplier_invoices v_inv
    join cash_movements m on m.supplier_invoice_id = v_inv.id
    left join suppliers s on s.id = v_inv.supplier_id
   where v_inv.status = 'pagata'
     and v_inv.payment_method = 'anticipo'
     and (p_dal is null or m.movement_date >= p_dal)
     and (p_al  is null or m.movement_date <= p_al)

  union all

  -- (d) pagata a rate, ma le rate non fanno piu' fattura + costo extra, o la
  --     fattura ha anche l'uscita unica (pagata due volte).
  select 'rate_non_tornano'::text,
         (v_inv.paid_at at time zone 'Europe/Rome')::date,
         v_inv.amount,
         'Fattura ' || coalesce(v_inv.invoice_number, '(senza numero)')
           || coalesce(' — ' || s.name, ''),
         case when exists (select 1 from cash_movements m where m.supplier_invoice_id = v_inv.id)
              then 'Risulta pagata a rate e in prima nota c''e'' anche un''uscita unica: la spesa e'' contata due volte.'
              else 'Le rate in prima nota non fanno piu'' quanto la fattura piu'' il costo extra: una rata e'' stata cancellata o cambiata a mano.'
         end
    from supplier_invoices v_inv
    join pagamenti_a_rate p on p.supplier_invoice_id = v_inv.id
    left join suppliers s on s.id = v_inv.supplier_id
   where v_inv.status = 'pagata'
     and v_inv.payment_method = 'a_rate'
     and ( exists (select 1 from cash_movements m where m.supplier_invoice_id = v_inv.id)
           or coalesce((select sum(m.amount) from cash_movements m where m.pagamento_a_rate_id = p.id), 0)
              <> da_pagare(v_inv) + p.costo_extra )
     and (p_dal is null or (v_inv.paid_at at time zone 'Europe/Rome')::date >= p_dal)
     and (p_al  is null or (v_inv.paid_at at time zone 'Europe/Rome')::date <= p_al)

  union all

  select 'movimento_senza_fattura'::text,
         m.movement_date,
         m.amount,
         coalesce(nullif(m.business_purpose, ''), 'Uscita senza descrizione'),
         'Uscita con documento «fattura» che non risulta collegata a nessuna fattura registrata.'
    from cash_movements m
   where m.direction = 'uscita'
     and m.tipo_documento = 'fattura'
     and m.supplier_invoice_id is null
     -- (e) una rata e' collegata alla fattura tramite il suo piano.
     and m.pagamento_a_rate_id is null
     and (p_dal is null or m.movement_date >= p_dal)
     and (p_al  is null or m.movement_date <= p_al)

  order by 2 desc nulls last;
end
$function$;

revoke all on function quadratura_pagamenti(date, date) from public, anon, authenticated;
grant execute on function quadratura_pagamenti(date, date) to authenticated;

-- ---------------------------------------------------------------------
-- VERIFICA — provata e annullata, zero residui
-- ---------------------------------------------------------------------
do $verifica$
declare
  v_foto     jsonb := foto_righe();
  v_titolare uuid;
  v_staff    uuid;
  v_srls     uuid;
  v_forn     uuid;
  v_fat      uuid;
  v_fat2     uuid;
  v_conto    uuid;
  v_banca    uuid;
  v_prima    numeric;
  v_dopo     numeric;
  v_n        integer;
  v_somma    numeric;
  v_rata     uuid;
  v_rifiuto  boolean;
  v_rate     jsonb;
begin
  select user_id into v_titolare from user_roles where role = 'titolare' limit 1;
  select user_id into v_staff from user_roles where role = 'staff' limit 1;
  select id into v_srls from entities where entity_type = 'srls' limit 1;
  if v_titolare is null or v_staff is null or v_srls is null then
    raise exception 'VERIFICA: servono un titolare, uno staff e Borgo 58.';
  end if;

  begin
    insert into suppliers (entity_id, name) values (v_srls, 'ZZ fornitore a rate') returning id into v_forn;
    insert into supplier_invoices (entity_id, supplier_id, invoice_number, invoice_date, due_date, amount)
    values (v_srls, v_forn, 'ZZ-862639', current_date, current_date, 177.50) returning id into v_fat;
    insert into supplier_invoices (entity_id, supplier_id, invoice_number, invoice_date, due_date, amount)
    values (v_srls, v_forn, 'ZZ-SECCA', current_date, current_date, 100.00) returning id into v_fat2;

    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    set local role authenticated;

    select saldo_banca into v_prima from saldo_tesoreria(v_srls);

    -- (1) Il caso vero: 6 rate che sommano 186,04. Una oggi, le altre nei mesi dopo.
    v_rate := jsonb_build_array(
      jsonb_build_object('data', current_date,       'importo', 31.00),
      jsonb_build_object('data', current_date + 30,  'importo', 31.00),
      jsonb_build_object('data', current_date + 60,  'importo', 31.00),
      jsonb_build_object('data', current_date + 90,  'importo', 31.00),
      jsonb_build_object('data', current_date + 120, 'importo', 31.00),
      jsonb_build_object('data', current_date + 150, 'importo', 31.04));

    -- (1a) Rate che non tornano: rifiutate, e la fattura resta da pagare.
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, v_rate, 0, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%non tornano%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (1a): rate che non sommano fattura + extra sono state accettate.'; end if;
    if (select status::text from supplier_invoices where id = v_fat) <> 'da_pagare' then
      raise exception 'VERIFICA (1a): il rifiuto ha lasciato la fattura pagata.';
    end if;

    -- (1b) Una rata sola: rifiutata (e' il pagamento normale).
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, jsonb_build_array(jsonb_build_object('data', current_date, 'importo', 186.04)), 8.54, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%da 2 a 60%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (1b): una rata sola e'' stata accettata.'; end if;

    -- (2) Il pagamento giusto.
    perform paga_fattura_a_rate(v_fat, v_rate, 8.54, 'Klarna');

    select count(*), coalesce(sum(m.amount), 0) into v_n, v_somma
      from cash_movements m join pagamenti_a_rate p on p.id = m.pagamento_a_rate_id
     where p.supplier_invoice_id = v_fat;
    if v_n <> 6 or v_somma <> 186.04 then
      raise exception 'VERIFICA (2): attese 6 rate per 186,04, trovate % per %.', v_n, v_somma;
    end if;
    if (select payment_method from supplier_invoices where id = v_fat) <> 'a_rate'
       or (select status::text from supplier_invoices where id = v_fat) <> 'pagata' then
      raise exception 'VERIFICA (2): la fattura non risulta pagata a rate.';
    end if;
    -- Niente uscita unica da 177,50: la spesa e' una volta sola.
    if exists (select 1 from cash_movements where supplier_invoice_id = v_fat) then
      raise exception 'VERIFICA (2): la fattura a rate ha anche l''uscita unica: spesa contata due volte.';
    end if;

    -- (3) Il saldo: scende SOLO della rata di oggi (31,00), non di tutte.
    select saldo_banca into v_dopo from saldo_tesoreria(v_srls);
    if v_prima - v_dopo <> 31.00 then
      raise exception 'VERIFICA (3): il saldo doveva scendere di 31,00 (solo la rata di oggi), e'' sceso di %.', v_prima - v_dopo;
    end if;

    -- (4) Le rate future sono uscite attese: 5 (tutte tranne quella di oggi), per 155,04.
    select count(*), coalesce(sum(m.importo), 0) into v_n, v_somma
      from movimenti_attesi(v_srls, current_date + 200) m
     where m.origine = 'uscita_futura'
       and m.descrizione like '%Rata % di 6 fattura ZZ-862639%';
    if v_n <> 5 or v_somma <> 155.04 then
      raise exception 'VERIFICA (4): attese 5 rate future per 155,04, trovate % per %.', v_n, v_somma;
    end if;
    -- La fattura non e' piu' fra le «fatture da pagare» attese.
    select count(*) into v_n from movimenti_attesi(v_srls, current_date + 200) m
     where m.origine = 'fattura' and m.riferimento = v_fat;
    if v_n <> 0 then raise exception 'VERIFICA (4): la fattura pagata a rate e'' ancora fra le fatture attese.'; end if;

    -- (5) Una seconda volta: rifiutata.
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, v_rate, 8.54, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%gia'' pagata%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (5): la fattura si e'' pagata a rate due volte.'; end if;
    -- E il pagamento normale non la paga di nuovo.
    v_rifiuto := false;
    begin
      perform pay_supplier_invoice(v_fat, 'bonifico');
    exception when raise_exception then v_rifiuto := sqlerrm like '%gia'' pagata%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (5b): una fattura pagata a rate si e'' pagata anche in un colpo.'; end if;

    -- (6) La quadratura non segnala niente su questa fattura.
    select count(*) into v_n from quadratura_pagamenti(null, null) q
     where q.descrizione like '%ZZ-862639%';
    if v_n <> 0 then raise exception 'VERIFICA (6): la quadratura segnala % righe su una fattura a rate in regola.', v_n; end if;

    -- (7) ABBINAMENTO: l'addebito della banca da 31,00 si abbina alla rata di oggi.
    -- ⚠️ Una rata (mezzo banca) prende da sola il conto predefinito della
    --    societa' — come ogni uscita di banca —: l'addebito va caricato su
    --    QUEL conto, ed e' quello che succede nella vita vera.
    select m.id, m.conto_id into v_rata, v_conto
      from cash_movements m join pagamenti_a_rate p on p.id = m.pagamento_a_rate_id
     where p.supplier_invoice_id = v_fat and m.movement_date = current_date;
    if v_conto is null then raise exception 'VERIFICA (7): la rata non ha preso nessun conto di banca.'; end if;
    reset role;
    insert into movimenti_banca (conto_id, impronta, data_contabile, data_valuta, importo, descrizione, flusso)
    values (v_conto, 'ZZ-rata-1', current_date, current_date, -31.00, 'ZZ KLARNA RATA 1', 'ZZ')
    returning id into v_banca;
    set local role authenticated;
    -- La banca la propone da sola.
    select count(*) into v_n from proposte_movimento_banca(v_banca) q where q.genere = 'movimento' and q.rif_id = v_rata;
    if v_n <> 1 then raise exception 'VERIFICA (7a): la banca non propone la rata (%).', v_n; end if;
    perform abbina_movimento_banca(v_banca, v_rata);
    if (select cash_movement_id from movimenti_banca where id = v_banca) is distinct from v_rata then
      raise exception 'VERIFICA (7b): la rata non risulta abbinata.';
    end if;

    -- (8) Con una rata abbinata il pagamento NON si annulla.
    v_rifiuto := false;
    begin
      perform annulla_pagamento_fattura(v_fat);
    exception when raise_exception then v_rifiuto := sqlerrm like '%abbinata a un movimento della banca%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (8): annullato un pagamento a rate con una rata gia'' abbinata.'; end if;

    -- (9) Una rata cancellata a mano: la quadratura la vede.
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', v_titolare, 'role', 'authenticated')::text, true);
    delete from cash_movements m using pagamenti_a_rate p
     where p.id = m.pagamento_a_rate_id and p.supplier_invoice_id = v_fat and m.movement_date = current_date + 150;
    set local role authenticated;
    select count(*) into v_n from quadratura_pagamenti(null, null) q where q.genere = 'rate_non_tornano' and q.descrizione like '%ZZ-862639%';
    if v_n <> 1 then raise exception 'VERIFICA (9): la quadratura non vede la rata cancellata (%).', v_n; end if;

    -- (10) Annullare senza rate abbinate: via le rate, la fattura riapre.
    reset role;
    update movimenti_banca set cash_movement_id = null where id = v_banca;
    set local role authenticated;
    perform annulla_pagamento_fattura(v_fat);
    select count(*) into v_n from cash_movements m where m.pagamento_a_rate_id is not null and m.business_purpose like '%ZZ-862639%';
    if v_n <> 0 then raise exception 'VERIFICA (10): dopo l''annullo restano % rate.', v_n; end if;
    if (select status::text from supplier_invoices where id = v_fat) <> 'da_pagare'
       or (select payment_method from supplier_invoices where id = v_fat) is not null then
      raise exception 'VERIFICA (10): la fattura non e'' tornata da pagare.';
    end if;
    if exists (select 1 from pagamenti_a_rate where supplier_invoice_id = v_fat) then
      raise exception 'VERIFICA (10): resta il piano.';
    end if;

    -- (11) Il pagamento in un colpo solo funziona come prima, e non e' toccato.
    perform pay_supplier_invoice(v_fat2, 'bonifico');
    select count(*) into v_n from cash_movements where supplier_invoice_id = v_fat2;
    if v_n <> 1 then raise exception 'VERIFICA (11): il pagamento normale ha scritto % movimenti.', v_n; end if;

    -- (12) Lo staff riceve un rifiuto; anon non puo' nemmeno chiamarla.
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, v_rate, 8.54, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%Solo il titolare%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (12): lo staff ha pagato a rate.'; end if;
    reset role;
    perform set_config('request.jwt.claims', null, true);
    if has_function_privilege('anon', 'paga_fattura_a_rate(uuid, jsonb, numeric, text)', 'execute') then
      raise exception 'VERIFICA (12): anon puo'' pagare a rate.';
    end if;

    raise exception 'ZZ_ANNULLA';
  exception when others then
    if sqlerrm <> 'ZZ_ANNULLA' then raise; end if;
  end;

  reset role;
  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della fattura pagata a rate');

  raise notice 'Fatto: una fattura pagata a rate scrive le sue rate in prima nota (sommano fattura + costo extra, niente uscita unica); il saldo scende solo delle rate gia'' uscite; le rate future sono uscite attese; ogni rata si abbina all''addebito della banca; con una rata abbinata non si annulla; la quadratura vede una rata mancante; il pagamento normale e'' intatto; staff e anon respinti. Provato e annullato: zero residui.';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261224000001', 'la_fattura_pagata_a_rate')
on conflict (version) do nothing;
