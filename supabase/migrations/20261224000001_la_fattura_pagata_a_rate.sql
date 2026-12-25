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
-- ⚠️ Dal browser il piano si LEGGE soltanto: si scrive da paga_fattura_a_rate
-- e annulla_pagamento_fattura (definer). Cambiare il costo extra o il
-- finanziatore a mano farebbe divergere le rate dal piano.
revoke insert, update, delete on table pagamenti_a_rate from authenticated;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pagamenti_a_rate_finanziatore_corto') then
    alter table pagamenti_a_rate add constraint pagamenti_a_rate_finanziatore_corto
      check (finanziatore is null or char_length(finanziatore) <= 60);
  end if;
end $$;

-- Il legame fra una rata e il suo piano. `supplier_invoice_id` resta VUOTO
-- sulle rate apposta: l'indice «una fattura, un movimento» (13/08) vale per
-- il pagamento in un colpo solo, e una fattura a rate ha più movimenti.
alter table cash_movements
  add column if not exists pagamento_a_rate_id uuid references pagamenti_a_rate(id) on delete restrict;

comment on column cash_movements.pagamento_a_rate_id is
  'Se questa uscita e'' una rata di una fattura pagata a rate, il piano a cui appartiene (24/12/2026).';

-- ⚠️ Una rata NON e' anche «il pagamento unico» della fattura: i due modi di
-- pagare non si sommano (sarebbe la spesa contata due volte).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cash_movements_rata_non_e_pagamento_unico') then
    alter table cash_movements add constraint cash_movements_rata_non_e_pagamento_unico
      check (pagamento_a_rate_id is null or (supplier_invoice_id is null and direction = 'uscita' and mezzo = 'banca'));
  end if;
end $$;

create index if not exists idx_pagamenti_a_rate_entita on pagamenti_a_rate (entity_id);

create index if not exists idx_cash_movements_rata
  on cash_movements (pagamento_a_rate_id) where pagamento_a_rate_id is not null;

-- Le frasi dei vincoli: quando uno scatta, chi legge deve capire QUALE regola.
comment on constraint cash_movements_pagamento_a_rate_id_fkey on cash_movements is
  'Una rata deve appartenere a un piano di pagamento a rate che esiste: il piano non si cancella finche'' ci sono le sue rate.';
comment on constraint cash_movements_rata_non_e_pagamento_unico on cash_movements is
  'Una rata di una fattura pagata a rate e'' sempre un''uscita di banca e non puo'' essere anche il pagamento unico della fattura: sarebbe la spesa contata due volte.';
comment on constraint pagamenti_a_rate_costo_extra_check on pagamenti_a_rate is
  'Il costo extra di un pagamento a rate non puo'' essere negativo.';
comment on constraint pagamenti_a_rate_entity_id_fkey on pagamenti_a_rate is
  'Il pagamento a rate deve appartenere a una societa'' che esiste.';
comment on constraint pagamenti_a_rate_finanziatore_corto on pagamenti_a_rate is
  'Chi ha anticipato (es. Klarna) si scrive in al massimo 60 caratteri.';
comment on constraint pagamenti_a_rate_supplier_invoice_id_fkey on pagamenti_a_rate is
  'Il pagamento a rate deve riguardare una fattura che esiste; una fattura pagata a rate non si cancella: prima si annulla il pagamento.';
comment on constraint pagamenti_a_rate_supplier_invoice_id_key on pagamenti_a_rate is
  'Una fattura si paga a rate una volta sola: per rifare il piano si annulla il pagamento e si registra di nuovo.';

-- L'importo di una rata non si cambia da solo (stesso principio del 24/11 per
-- i pagamenti di fattura): se il piano era sbagliato si annulla il pagamento
-- e lo si rifa. Data, nota e mezzo si correggono ancora.
create or replace function rata_di_fattura_importo_fermo()
returns trigger language plpgsql set search_path = public as $funzione$
begin
  raise exception 'Questa e'' una rata di una fattura pagata a rate: l''importo non si cambia da qui (era % euro, non puo'' diventare % euro). Se il piano era sbagliato, annulla il pagamento della fattura e registralo di nuovo.',
    to_char(old.amount, 'FM999999990.00'), to_char(new.amount, 'FM999999990.00')
    using errcode = 'check_violation';
end $funzione$;
revoke all on function rata_di_fattura_importo_fermo() from public, anon, authenticated;
drop trigger if exists rata_di_fattura_importo_fermo on cash_movements;
create trigger rata_di_fattura_importo_fermo
  before update of amount on cash_movements
  for each row
  when (old.pagamento_a_rate_id is not null and new.amount is distinct from old.amount)
  execute function rata_di_fattura_importo_fermo();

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
-- rete-guardie: paga_fattura_a_rate — la funzione nasce in questa migrazione (gia' provata in una versione precedente su Prova): il rifiuto sul formato della rata e' diventato piu' preciso, non e' stato perso nulla.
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
  v_fin        text := left(nullif(btrim(coalesce(p_finanziatore, '')), ''), 60);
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

  -- ⚠️ Le fatture dell'investimento hanno un loro collegamento al piano
  -- (la spunta si eredita dal pagamento unico): le rate non lo ereditano
  -- ancora. Meglio un rifiuto chiaro che un «speso» del piano che non sale.
  if v_inv.e_investimento then
    raise exception 'Questa fattura e'' segnata come investimento: per ora si paga in un colpo solo. Il pagamento a rate delle fatture dell''investimento non e'' ancora previsto.';
  end if;

  v_dovuto := da_pagare(v_inv);
  if v_dovuto <= 0 then
    raise exception 'Questa fattura e'' gia'' coperta da note di credito: non c''e'' niente da pagare a rate.';
  end if;

  -- Ogni rata: una data e un importo positivo in euro e centesimi.
  -- ⚠️ Il formato si controlla PRIMA del cast: una data o un importo
  -- malformati sono un rifiuto parlante, non un errore del programma.
  for r in select x from jsonb_array_elements(p_rate) as t(x) loop
    if jsonb_typeof(r.x) <> 'object'
       or coalesce(r.x->>'data', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(r.x->>'importo', '') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' then
      raise exception 'Ogni rata ha una data (AAAA-MM-GG) e un importo in euro e centesimi.';
    end if;
    -- Una data nel formato giusto ma che non esiste (30 febbraio, mese 13).
    begin
      perform (r.x->>'data')::date;
    exception when others then
      raise exception 'La data di una rata (%) non esiste.', r.x->>'data';
    end;
    -- Date ragionevoli: da un anno prima della fattura a cinque anni da oggi.
    if (r.x->>'data')::date < v_inv.invoice_date - 365
       or (r.x->>'data')::date > (now() at time zone 'Europe/Rome')::date + 1826 then
      raise exception 'La data di una rata (%) e'' fuori misura: da un anno prima della fattura a cinque anni da oggi.', r.x->>'data';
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
  v_rate  uuid[];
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
    -- Le rate si BLOCCANO prima di guardare se una e' abbinata: un abbinamento
    -- che arriva nel frattempo aspetta, invece di essere scollegato in silenzio.
    select array_agg(id) into v_rate from cash_movements where pagamento_a_rate_id = v_piano;
    perform 1 from cash_movements where id = any(coalesce(v_rate, '{}')) for update;
    if exists (
         select 1 from movimenti_banca b
          where b.cash_movement_id = any(coalesce(v_rate, '{}'))) then
      raise exception
        'Almeno una rata di questa fattura e'' gia'' abbinata a un movimento della banca: i soldi sono usciti davvero. Scollega prima l''abbinamento in Banca.';
    end if;
    -- Si sganciano dal piano e poi si cancellano: la guardia sulle cancellazioni
    -- vieta di togliere una rata dalla prima nota, ma QUI e' proprio l'annullo.
    update cash_movements set pagamento_a_rate_id = null where id = any(coalesce(v_rate, '{}'));
    delete from cash_movements where id = any(coalesce(v_rate, '{}'));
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
     and not (v_inv.payment_method = 'a_rate'
              and exists (select 1 from pagamenti_a_rate p where p.supplier_invoice_id = v_inv.id))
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
-- 6. I NUMERI FISCALI non contano le rate come un secondo costo
-- ---------------------------------------------------------------------
-- 🔴 TROVATO DALL'ESAME DEL DATABASE (24/12/2026). `rettifiche_fiscali` e
-- `costi_da_classificare` contano come costo ogni uscita di prima nota che
-- NON ha `supplier_invoice_id` (le uscite «libere»), e ogni fattura alla sua
-- data. Le rate hanno `supplier_invoice_id` vuoto apposta (l'indice «una
-- fattura, un movimento»): senza questa correzione la Deghi sarebbe entrata
-- DUE volte — 177,50 dalla fattura e 186,04 dalle rate, ~363 € di costo.
--
-- ⚠️ RIPRESE DAL DATABASE (regola del 18/08, pg_get_functiondef), con due
-- sole righe cambiate per funzione:
--   (1) le rate escono dalle uscite «libere» (`pagamento_a_rate_id is null`);
--   (2) il COSTO EXTRA (8,54) entra come costo A SÉ, alla data della prima
--       rata, SENZA regola di deducibilità: compare fra i costi «da
--       classificare», così se ne decide il trattamento con la commercialista
--       invece di contarlo deducibile per sbaglio o perderlo in silenzio.
-- Il costo e' quindi: fattura (177,50, con la sua regola) + costo extra
-- (8,54, da classificare). Le rate non sono un costo: sono come escono i soldi.

CREATE OR REPLACE FUNCTION public.rettifiche_fiscali(p_entity_id uuid, p_anno integer)
 RETURNS TABLE(costi_totali numeric, costi_classificati numeric, quota_deducibile numeric, rettifica_in_aumento numeric, non_classificato numeric, righe_non_classificate integer, senza_documento numeric, plafond numeric, eccedenza_plafond numeric, regole_non_confermate integer, avvertenza text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_plafond numeric;
  v_ricavi  numeric;
  v_perc    numeric;
begin
  if not is_titolare() then
    raise exception 'I numeri fiscali sono riservati al titolare.';
  end if;

  select annual_revenue_estimate, plafond_rappresentanza_percento
    into v_ricavi, v_perc
    from fiscal_settings where entity_id = p_entity_id;

  v_plafond := case when v_ricavi is not null and v_ricavi > 0
                    then round(v_ricavi * coalesce(v_perc, 0) / 100, 2) else null end;

  return query
  with righe as (
    select m.amount as importo,
           coalesce(m.regola_deducibilita_id, c.regola_deducibilita_id) as regola_id,
           (m.mezzo = 'cassa') as in_contante,
           (m.tipo_documento <> 'non_documentato') as documentato
      from cash_movements m
      left join cash_causali c on c.id = m.causale_id
     where m.entity_id = p_entity_id
       and m.direction = 'uscita'
       and extract(year from m.movement_date) = p_anno
       and coalesce(c.di_sistema, false) = false
       -- LA RIGA DEL §9: l'uscita che paga una fattura non e' un secondo
       -- costo, e' lo stesso costo che esce dal conto.
       and m.supplier_invoice_id is null
       -- Lo stesso vale per una RATA di una fattura pagata a rate (24/12/2026).
       and m.pagamento_a_rate_id is null
    union all
    select i.amount,
           coalesce(i.regola_deducibilita_id, s.regola_deducibilita_id),
           (i.payment_method = 'contante'),
           true
      from supplier_invoices i
      left join suppliers s on s.id = i.supplier_id
     where i.entity_id = p_entity_id
       and extract(year from i.invoice_date) = p_anno
    union all
    -- Il costo extra di una fattura pagata a rate (es. 8,54 € di Klarna):
    -- un costo a se', senza regola, alla data della prima rata. Da classificare.
    select p.costo_extra,
           null::uuid,
           false,
           true
      from pagamenti_a_rate p
     where p.entity_id = p_entity_id
       and p.costo_extra > 0
       and extract(year from (select min(m.movement_date) from cash_movements m where m.pagamento_a_rate_id = p.id)) = p_anno
    union all
    -- Le note di credito: costo negativo, con la regola che eredita dalla
    -- fattura corretta o dal fornitore.
    -- ⚠️ `in_contante` si eredita anch'esso: una regola che vieta il
    -- contante azzera la quota della fattura, e se la nota non ereditasse
    -- lo stesso trattamento sottrarrebbe da una quota che vale zero —
    -- lasciando un deducibile NEGATIVO.
    select - n.importo,
           coalesce(n.regola_deducibilita_id, f.regola_deducibilita_id, s2.regola_deducibilita_id),
           (f.payment_method = 'contante'),
           true
      from note_credito n
      left join supplier_invoices f on f.id = n.fattura_id
      left join suppliers s2 on s2.id = n.supplier_id
     where n.entity_id = p_entity_id
       and extract(year from n.data) = p_anno
    union all
    select a.importo,
           a.regola_deducibilita_id,
           (a.fondi = 'contanti'),
           (a.documento_riferimento is not null)
      from anticipazioni_socio a
     where a.entity_id = p_entity_id
       and extract(year from a.pagata_il) = p_anno
       and a.supplier_invoice_id is null
  ),
  valutate as (
    select r.importo, r.regola_id, q.quota, q.stato,
           coalesce(g.soggetta_a_plafond, false) as a_plafond
      from righe r
      cross join lateral quota_deducibile(r.importo, r.regola_id, r.in_contante, r.documentato) q
      left join regole_deducibilita g on g.id = r.regola_id
  ),
  plafonate as (
    select sum(quota) filter (where a_plafond)     as quota_plafond,
           sum(quota) filter (where not a_plafond) as quota_libera
      from valutate
  )
  select
    coalesce((select sum(importo) from valutate), 0),
    coalesce((select sum(importo) from valutate where stato <> 'da_classificare'), 0),
    coalesce((select quota_libera from plafonate), 0)
      + case when v_plafond is null then coalesce((select quota_plafond from plafonate), 0)
             else least(coalesce((select quota_plafond from plafonate), 0), v_plafond) end,
    coalesce((select sum(importo) from valutate where stato <> 'da_classificare'), 0)
      - (coalesce((select quota_libera from plafonate), 0)
         + case when v_plafond is null then coalesce((select quota_plafond from plafonate), 0)
                else least(coalesce((select quota_plafond from plafonate), 0), v_plafond) end),
    coalesce((select sum(importo) from valutate where stato = 'da_classificare'), 0),
    coalesce((select count(*) from valutate where stato = 'da_classificare'), 0)::integer,
    coalesce((select sum(importo) from valutate where stato = 'indeducibile'), 0),
    v_plafond,
    case when v_plafond is null then 0
         else greatest(coalesce((select quota_plafond from plafonate), 0) - v_plafond, 0) end,
    (select count(*)::integer from regole_deducibilita where attiva and verificata_il is null),
    (case
       when (select count(*) from valutate where stato = 'da_classificare') > 0 then
         'Attenzione: '
         || (select count(*) from valutate where stato = 'da_classificare')
         || ' voci di costo non sono ancora classificate e NON sono contate ne'' fra i deducibili ne'' fra gli indeducibili. '
         || 'L''imponibile vero sta fra quello calcolato qui e quello aumentato di tutto il non classificato.'
       else 'Tutte le voci di costo del periodo sono classificate.'
     end)
    || (case
          when (select count(*) from regole_deducibilita where attiva and verificata_il is null) > 0 then
            ' Alcune regole non sono ancora state confermate dalla commercialista (quesiti L4 e L9).'
          else '' end)
    || (case when v_plafond is null
             then ' Il plafond della rappresentanza non e'' applicato: manca la stima dei ricavi annui nel Simulatore.'
             else '' end)
    || ' Versamenti in banca, differenze di cassa e rimborsi al titolare non sono costi e non sono contati: '
    || 'quello che hai anticipato di tasca tua e'' contato una volta sola, sulla nota. '
    || 'La fattura conta una volta sola, alla sua data: l''uscita che la paga non e'' un secondo costo. '
    || 'Le note di credito sono sottratte alla loro data.';
end;
$function$;

CREATE OR REPLACE FUNCTION public.costi_da_classificare(p_entity_id uuid, p_anno integer)
 RETURNS TABLE(origine text, riga_id uuid, data date, etichetta text, importo numeric, motivo text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_titolare() then
    raise exception 'I numeri fiscali sono riservati al titolare.';
  end if;

  return query
  select 'prima_nota'::text, m.id, m.movement_date,
         coalesce(c.label, m.note, 'Uscita senza causale')::text,
         m.amount,
         case when m.tipo_documento = 'non_documentato'
              then 'Senza documento: indeducibile. Se il documento esiste, indicalo.'
              else 'Nessuna regola: ne'' sulla riga ne'' sulla causale.' end::text
    from cash_movements m
    left join cash_causali c on c.id = m.causale_id
   where m.entity_id = p_entity_id
     and m.direction = 'uscita'
     and extract(year from m.movement_date) = p_anno
     and coalesce(c.di_sistema, false) = false
     and m.supplier_invoice_id is null
     -- Una rata non e' un costo a se' (24/12/2026): il costo e' la fattura.
     and m.pagamento_a_rate_id is null
     and (m.tipo_documento = 'non_documentato'
          or coalesce(m.regola_deducibilita_id, c.regola_deducibilita_id) is null)
  union all
  select 'fattura'::text, i.id, i.invoice_date,
         coalesce(s.name, 'Fornitore')::text || coalesce(' — ' || i.invoice_number, ''),
         i.amount,
         'Nessuna regola: ne'' sulla fattura ne'' sul fornitore.'::text
    from supplier_invoices i
    left join suppliers s on s.id = i.supplier_id
   where i.entity_id = p_entity_id
     and extract(year from i.invoice_date) = p_anno
     and coalesce(i.regola_deducibilita_id, s.regola_deducibilita_id) is null
  union all
  -- Il costo extra di una fattura pagata a rate (24/12/2026): non ha una
  -- regola, e va deciso con la commercialista come trattarlo.
  select 'costo_rate'::text, p.id,
         (select min(m.movement_date) from cash_movements m where m.pagamento_a_rate_id = p.id),
         ('Costo del pagamento a rate' || coalesce(' (' || p.finanziatore || ')', '')
           || ' — fattura ' || coalesce(i.invoice_number, 's.n.'))::text,
         p.costo_extra,
         'Il costo extra di un pagamento a rate non ha ancora una regola: chiedi alla commercialista come trattarlo.'::text
    from pagamenti_a_rate p
    join supplier_invoices i on i.id = p.supplier_invoice_id
   where p.entity_id = p_entity_id
     and p.costo_extra > 0
     and extract(year from (select min(m.movement_date) from cash_movements m where m.pagamento_a_rate_id = p.id)) = p_anno
  union all
  -- ⚠️ La nota compare con l'importo NEGATIVO, che e' quello che vale:
  -- scriverla positiva farebbe leggere «altri 40 euro da classificare»
  -- dove ce ne sono 40 in meno.
  select 'nota_credito'::text, n.id, n.data,
         ('Nota di credito ' || coalesce(n.numero, '(senza numero)')
           || coalesce(' — ' || s2.name, ''))::text,
         - n.importo,
         'Nessuna regola: ne'' sulla nota, ne'' sulla fattura corretta, ne'' sul fornitore.'::text
    from note_credito n
    left join supplier_invoices f on f.id = n.fattura_id
    left join suppliers s2 on s2.id = n.supplier_id
   where n.entity_id = p_entity_id
     and extract(year from n.data) = p_anno
     and coalesce(n.regola_deducibilita_id, f.regola_deducibilita_id, s2.regola_deducibilita_id) is null
  union all
  select 'anticipazione'::text, a.id, a.pagata_il,
         ('Hai messo di tasca tua — ' || t.etichetta)::text,
         a.importo,
         case when a.documento_riferimento is null
              then 'Senza documento: indeducibile. Se hai la ricevuta, indicala.'
              else 'Nessuna regola assegnata.' end::text
    from anticipazioni_socio a
    join tag_anticipazioni t on t.id = a.tag_id
   where a.entity_id = p_entity_id
     and extract(year from a.pagata_il) = p_anno
     and a.supplier_invoice_id is null
     and (a.documento_riferimento is null or a.regola_deducibilita_id is null)
  order by 3 desc;
end;
$function$;

revoke all on function rettifiche_fiscali(uuid, integer) from public, anon, authenticated;
grant execute on function rettifiche_fiscali(uuid, integer) to authenticated;
revoke all on function costi_da_classificare(uuid, integer) from public, anon, authenticated;
grant execute on function costi_da_classificare(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Una rata non si cancella dalla prima nota
-- ---------------------------------------------------------------------
-- ⚠️ RIPRESA DAL DATABASE (pg_get_functiondef), con UN ramo in piu': una
-- rata si toglie annullando il pagamento della fattura, non cancellandola
-- dalla prima nota (la fattura resterebbe pagata con un'uscita in meno).
CREATE OR REPLACE FUNCTION public.vieta_delete_movimento_con_documento()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_num text;
begin
  -- Il pagamento di una fattura.
  if old.supplier_invoice_id is not null then
    select coalesce(nullif(invoice_number, ''), 'senza numero')
      into v_num from supplier_invoices where id = old.supplier_invoice_id;
    raise exception
      'Questa uscita e'' il pagamento della fattura % : togliendola, la fattura resterebbe segnata pagata senza che sia uscito un euro. Per disfare, usa «Annulla il pagamento» sulla fattura.',
      coalesce(v_num, 'collegata');
  end if;

  -- Una rata di una fattura pagata a rate (24/12/2026).
  if old.pagamento_a_rate_id is not null then
    raise exception
      'Questa uscita e'' una rata di una fattura pagata a rate: togliendola, la fattura resterebbe pagata con un''uscita in meno. Per disfare, usa «Annulla il pagamento» sulla fattura.';
  end if;

  -- L'incasso di una fattura ai clienti (13/11/2026).
  if old.fattura_emessa_id is not null then
    select numero || '/' || anno into v_num from fatture_emesse where id = old.fattura_emessa_id;
    raise exception
      'Questa entrata e'' l''incasso della fattura % : togliendola, la fattura resterebbe incassata senza che sia entrato un euro. Per disfare, usa «Annulla l''incasso» sulla fattura.',
      coalesce(v_num, 'collegata');
  end if;

  -- Il rimborso di una nota «di tasca mia». Il vincolo `check` gia' lo
  -- impediva, ma con un errore illeggibile: qui la frase dice cosa fare.
  if exists (select 1 from anticipazioni_socio where movimento_id = old.id) then
    raise exception
      'Questa uscita e'' il rimborso di una nota «ho messo di tasca mia»: togliendola, la nota resterebbe pareggiata senza che i soldi siano usciti. Per disfare, usa «Annulla il rimborso» sulla nota.';
  end if;

  return old;
end;
$function$;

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
  v_costi0   numeric;
  v_costi    numeric;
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
    select costi_totali into v_costi0 from rettifiche_fiscali(v_srls, extract(year from current_date)::integer);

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

    -- (2b) NIENTE DOPPIO COSTO nei numeri fiscali: il costo sale solo del costo
    --      extra (8,54): la fattura c'era gia' (177,50), le rate non sono un costo.
    select costi_totali into v_costi from rettifiche_fiscali(v_srls, extract(year from current_date)::integer);
    if v_costi - v_costi0 <> 8.54 then
      raise exception 'VERIFICA (2b): il costo fiscale doveva salire di 8,54 (solo il costo extra), e'' salito di %.', v_costi - v_costi0;
    end if;
    if exists (select 1 from costi_da_classificare(v_srls, extract(year from current_date)::integer) c
                where c.origine = 'prima_nota'
                  and c.riga_id in (select id from cash_movements where pagamento_a_rate_id is not null)) then
      raise exception 'VERIFICA (2b): una rata e'' finita fra i costi da classificare.';
    end if;
    select count(*) into v_n from costi_da_classificare(v_srls, extract(year from current_date)::integer) c
     where c.origine = 'costo_rate' and c.importo = 8.54;
    if v_n <> 1 then raise exception 'VERIFICA (2b): il costo extra non e'' fra i costi da classificare (%).', v_n; end if;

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

    -- (9) Una rata NON si cancella dalla prima nota, e non si cambia l'importo.
    reset role;
    v_rifiuto := false;
    begin
      delete from cash_movements m using pagamenti_a_rate p
       where p.id = m.pagamento_a_rate_id and p.supplier_invoice_id = v_fat and m.movement_date = current_date + 150;
    exception when raise_exception then v_rifiuto := sqlerrm like '%una rata di una fattura pagata a rate%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (9): una rata si e'' potuta cancellare dalla prima nota.'; end if;
    set local role authenticated;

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

    -- (10b) Date fuori misura e formati malformati: rifiuto parlante.
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, jsonb_build_array(
        jsonb_build_object('data', '0001-01-01', 'importo', 90.00),
        jsonb_build_object('data', current_date, 'importo', 96.04)), 8.54, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%fuori misura%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (10b): una data del 1 d.C. e'' stata accettata.'; end if;
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat, jsonb_build_array(
        jsonb_build_object('data', '', 'importo', 'abc'),
        jsonb_build_object('data', current_date, 'importo', 96.04)), 8.54, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%AAAA-MM-GG%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (10c): una rata malformata non ha avuto un rifiuto parlante.'; end if;

    -- (10d) L'importo di una rata non si cambia da solo; la data si'.
    perform paga_fattura_a_rate(v_fat, v_rate, 8.54, 'K' || repeat('x', 100));
    if (select char_length(finanziatore) from pagamenti_a_rate where supplier_invoice_id = v_fat) <> 60 then
      raise exception 'VERIFICA (10d): il finanziatore non e'' stato accorciato a 60.';
    end if;
    v_rifiuto := false;
    begin
      update cash_movements m set amount = 1.00
        from pagamenti_a_rate p
       where p.id = m.pagamento_a_rate_id and p.supplier_invoice_id = v_fat and m.movement_date = current_date;
    exception when check_violation then v_rifiuto := sqlerrm like '%rata di una fattura%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (10e): l''importo di una rata si e'' potuto cambiare.'; end if;
    update cash_movements m set movement_date = current_date + 1
      from pagamenti_a_rate p
     where p.id = m.pagamento_a_rate_id and p.supplier_invoice_id = v_fat and m.movement_date = current_date;
    -- Dal browser il piano non si scrive.
    v_rifiuto := false;
    begin
      update pagamenti_a_rate set costo_extra = 0 where supplier_invoice_id = v_fat;
    exception when insufficient_privilege then v_rifiuto := true;
    end;
    if not v_rifiuto then raise exception 'VERIFICA (10f): il piano si scrive dal browser.'; end if;
    -- Una fattura 'a_rate' senza piano e' segnalata come pagata senza movimento.
    perform annulla_pagamento_fattura(v_fat);
    reset role;
    update supplier_invoices set status = 'pagata', paid_at = now(), payment_method = 'a_rate' where id = v_fat;
    set local role authenticated;
    select count(*) into v_n from quadratura_pagamenti(null, null) q
     where q.genere = 'fattura_senza_movimento' and q.descrizione like '%ZZ-862639%';
    if v_n <> 1 then raise exception 'VERIFICA (10g): una fattura a_rate senza piano non e'' segnalata (%).', v_n; end if;
    perform annulla_pagamento_fattura(v_fat);

    -- (10h) Una data che non esiste: rifiuto parlante.
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat2, jsonb_build_array(
        jsonb_build_object('data', '2026-02-30', 'importo', 50.00),
        jsonb_build_object('data', current_date, 'importo', 50.00)), 0, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%non esiste%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (10h): una data inesistente non ha avuto un rifiuto parlante.'; end if;

    -- (10i) Una fattura dell'investimento non si paga a rate (per ora).
    reset role;
    update supplier_invoices set e_investimento = true where id = v_fat2;
    set local role authenticated;
    v_rifiuto := false;
    begin
      perform paga_fattura_a_rate(v_fat2, jsonb_build_array(
        jsonb_build_object('data', current_date, 'importo', 50.00),
        jsonb_build_object('data', current_date + 30, 'importo', 50.00)), 0, 'Klarna');
    exception when raise_exception then v_rifiuto := sqlerrm like '%investimento%';
    end;
    if not v_rifiuto then raise exception 'VERIFICA (10i): una fattura dell''investimento si e'' pagata a rate.'; end if;
    reset role;
    update supplier_invoices set e_investimento = false where id = v_fat2;
    set local role authenticated;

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
