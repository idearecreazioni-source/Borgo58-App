-- ============================================================================
-- MEMO LIBERO, PASSO L2: LA PORTA `memo_interroga` (30/11/2026)
-- ============================================================================
-- Piano: PIANO_MEMO_libero_21-11.md (strada B, approvata il 23/11; L2 confermata da Alessio il 30/11).
-- L1 (20261128000001) ha creato il ruolo di sola lettura `memo_lettore` e dieci viste `memo_lettura.memo_v_*`.
-- Qui nasce l'UNICA porta per interrogarle: MEMO compila una SCHEDA (vista, intervallo di date, filtri, raggruppamenti, conti,
-- ordine, limite) e il database compone la domanda. Il modello NON scrive mai SQL.
--
-- 🔴 LE REGOLE, una per una:
--   1 · SOLO IL TITOLARE: `is_titolare()` e' la prima cosa che la funzione controlla.
--   2 · MAI NOMI SCELTI DAL MODELLO: ogni nome (vista, colonna) deve esistere nel catalogo, che si legge dal database
--       (`pg_class`/`pg_attribute`, schema `memo_lettura`, viste `memo_v_*`), e passa da `%I`. Ogni VALORE passa da `%L` dopo essere
--       stato convertito nel tipo della colonna. Gli alias delle misure li compone la funzione («somma_incasso»), non il modello.
--       Il modello non vede mai gli id veri: `riga_id` non e' nel catalogo.
--   3 · MAI `reset role`: la funzione passa al ruolo `memo_lettore` (con `set_config('role', ..., true)`, che vale fino a fine transazione) DOPO i controlli e non torna indietro;
--       finisce la transazione e il ruolo torna da solo. (Il ruolo di partenza e' `authenticator`, che puo' passare a `memo_lettore`
--       per il permesso dato dalla L1.)
--   4 · SCHEMA `net` e tutto il resto: il ruolo legge solo `memo_lettura`; nessun nome arriva alla domanda se non e' nel catalogo.
--   5 · INTERVALLO DI DATE OBBLIGATORIO per ogni vista che ha una colonna di data (massimo cinque anni). Le due anagrafiche
--       (personale, fornitori) non hanno data: l'intervallo li' non c'e'.
--   6 · LIMITE 200 righe (il modello puo' chiederne meno). Se le righe sono di piu', `troncato` dice «sono di piu'».
--   7 · SOLA LETTURA: la funzione e' `stable` e il ruolo non puo' scrivere.
--
-- ⚠️ I TRE SECONDI NON SI POSSONO METTERE QUI DENTRO: provato su Prova il 30/11, `statement_timeout` cambiato dentro una funzione
--    (con `set_config` o con la clausola `set` della funzione) NON ferma la domanda in corso, perche' il conto alla rovescia parte
--    con il comando che chiama la funzione; e `explain` (per un freno sul costo stimato) e il comando `set local role` sono vietati
--    dentro una funzione `stable`, che e' la garanzia di sola lettura che si vuole tenere. Quello che c'e' QUI: una sola vista per
--    domanda (nessun join scelto dal modello), massimo 200 righe, intervallo di date al massimo cinque anni. I tre secondi veri li
--    mette chi chiama (L3: la funzione online di MEMO), oltre al limite di tempo che Supabase da' gia' al ruolo `authenticated`.
-- ⚠️ UNA PORTA PER TRANSAZIONE: dopo la chiamata il ruolo resta `memo_lettore` fino a fine transazione (non c'e' `reset role`, per
--    scelta). Una seconda chiamata nella stessa transazione, o una scrittura (il registro di L3), fallirebbe con «permission denied».
--    Con PostgREST ogni chiamata e' una transazione a se': il registro si scrive in una chiamata separata, dopo.
-- ⚠️ LE ORE SONO ORE DI ROMA: le colonne di tipo `istante` escono e si filtrano come ora locale (`at time zone 'Europe/Rome'`).
-- ⚠️ IL REGISTRO delle domande non sta qui: questa funzione e' `stable` e non scrive. La scheda esatta e le righe lette le salva
--    chi chiama (L3, in `memo_messaggi.strumenti`).
-- ============================================================================

-- ---------------------------------------------------------------------
-- 1. IL CATALOGO: cosa si puo' interrogare. Si legge dal database, non e' scritto a mano.
-- ---------------------------------------------------------------------
create or replace function public.memo_catalogo()
returns jsonb
language plpgsql
stable
set search_path = pg_catalog, pg_temp
as $fn$
declare
  v_out jsonb := '{}'::jsonb;
  r record;
  v_nome text;
  v_data text;
  v_cols jsonb;
begin
  if not (select public.is_titolare()) then
    raise exception 'MEMO: il catalogo e'' del titolare.';
  end if;
  for r in
    select c.oid, c.relname, obj_description(c.oid, 'pg_class') as descrizione
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'memo_lettura' and c.relkind = 'v' and c.relname like 'memo\_v\_%'
     order by c.relname
  loop
    v_nome := substr(r.relname, 8);
    -- La colonna che dice QUANDO: l'intervallo di date si applica a lei. Le anagrafiche non ne hanno.
    v_data := case v_nome
      when 'conti_sala' then 'serata'
      when 'incassi_giornalieri' then 'serata'
      when 'prenotazioni' then 'data_prenotazione'
      when 'fatture_fornitori' then 'data_fattura'
      when 'ho_pagato_io' then 'pagata_il'
      when 'prestiti' then 'ricevuto_il'
      when 'assenze_personale' then 'dal'
      when 'posta' then 'ricevuta_il'
      else null
    end;
    select jsonb_object_agg(a.attname,
             case format_type(a.atttypid, null)
               when 'date' then 'data'
               when 'timestamp with time zone' then 'istante'
               when 'time without time zone' then 'ora'
               when 'integer' then 'intero'
               when 'smallint' then 'intero'
               when 'bigint' then 'intero'
               when 'numeric' then 'numero'
               when 'double precision' then 'numero'
               when 'real' then 'numero'
               when 'boolean' then 'si_no'
               when 'text' then 'testo'
               when 'character varying' then 'testo'
               when 'character' then 'testo'
               else 'altro'
             end)
      into v_cols
      from pg_attribute a
     where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
       and a.attname <> 'riga_id';
    v_out := v_out || jsonb_build_object(v_nome, jsonb_build_object(
      'descrizione', r.descrizione, 'colonna_data', v_data, 'colonne', coalesce(v_cols, '{}'::jsonb)));
  end loop;
  return jsonb_build_object('viste', v_out);
end;
$fn$;
comment on function public.memo_catalogo() is
  'Il catalogo di cio'' che MEMO puo'' interrogare: viste memo_lettura.memo_v_*, le loro colonne con il tipo, e la colonna di data per cui l''intervallo e'' obbligatorio. Solo il titolare. riga_id (l''id vero) non c''e'' (30/11/2026).';
revoke all on function public.memo_catalogo() from public, anon, authenticated;
grant execute on function public.memo_catalogo() to authenticated;

-- ---------------------------------------------------------------------
-- 2. LA PORTA
-- ---------------------------------------------------------------------
create or replace function public.memo_interroga(p_scheda jsonb)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog, pg_temp
as $fn$
declare
  c_limite_massimo constant integer := 200;
  v_cat      jsonb;
  v_vista    text;
  v_def      jsonb;
  v_cols     jsonb;
  v_datacol  text;
  v_datatipo text;
  v_dal      date;
  v_al       date;
  v_k        text;
  v_el       jsonb;
  v_val      jsonb;
  v_col      text;
  v_tipo     text;
  v_op       text;
  v_fn       text;
  v_per      text;
  v_base     text;
  v_alias    text;
  v_lit      text;
  v_lits     text[];
  v_dir      text;
  v_where    text[] := '{}';
  v_sel      text[] := '{}';
  v_grp      text[] := '{}';
  v_ord      text[] := '{}';
  v_nomi     text[] := '{}';
  v_desc     text[] := '{}';
  v_limite   integer := 50;
  v_aggr     boolean;
  v_sql      text;
  v_righe    jsonb;
  v_n        integer;
begin
  -- (1) il titolare, prima di tutto
  if not (select public.is_titolare()) then
    raise exception 'MEMO: la lettura libera e'' del titolare.';
  end if;
  if p_scheda is null or jsonb_typeof(p_scheda) <> 'object' then
    raise exception 'MEMO: la scheda deve essere un oggetto.';
  end if;

  -- (2) solo le chiavi previste
  for v_k in select jsonb_object_keys(p_scheda) loop
    if not (v_k = any (array['vista', 'dal', 'al', 'colonne', 'filtri', 'raggruppa', 'misure', 'ordina', 'limite'])) then
      raise exception 'MEMO: la scheda non ammette «%».', left(v_k, 40);
    end if;
  end loop;

  -- (3) la vista: deve essere nel catalogo
  if jsonb_typeof(p_scheda -> 'vista') is distinct from 'string' then
    raise exception 'MEMO: manca la vista da interrogare.';
  end if;
  v_vista := p_scheda ->> 'vista';
  v_cat := public.memo_catalogo();
  v_def := v_cat -> 'viste' -> v_vista;
  if v_def is null then
    raise exception 'MEMO: la vista «%» non esiste. Quelle che ci sono: %.', left(v_vista, 40),
      (select string_agg(k, ', ' order by k) from jsonb_object_keys(v_cat -> 'viste') k);
  end if;
  v_cols := v_def -> 'colonne';
  v_datacol := v_def ->> 'colonna_data';
  v_desc := v_desc || ('vista ' || v_vista);

  -- (4) l'intervallo di date: obbligatorio dove la vista ha una data, e massimo cinque anni
  if v_datacol is null then
    if p_scheda ? 'dal' or p_scheda ? 'al' then
      raise exception 'MEMO: la vista «%» non ha una data: niente intervallo.', v_vista;
    end if;
  else
    if not (p_scheda ? 'dal') or not (p_scheda ? 'al') then
      raise exception 'MEMO: serve l''intervallo di date (dal e al) per la vista «%», sulla colonna «%».', v_vista, v_datacol;
    end if;
    begin
      v_dal := (p_scheda ->> 'dal')::date;
      v_al  := (p_scheda ->> 'al')::date;
    exception when others then
      raise exception 'MEMO: dal e al devono essere date nel formato AAAA-MM-GG.';
    end;
    if v_dal is null or v_al is null or not isfinite(v_dal) or not isfinite(v_al) or v_al < v_dal then
      raise exception 'MEMO: l''intervallo di date e'' vuoto o rovesciato.';
    end if;
    if v_al - v_dal > 1830 then
      raise exception 'MEMO: l''intervallo di date puo'' essere lungo al massimo cinque anni.';
    end if;
    v_datatipo := v_cols ->> v_datacol;
    if v_datatipo = 'data' then
      v_where := v_where || format('%I between %L::date and %L::date', v_datacol, v_dal, v_al);
    else
      v_where := v_where || format('%I >= (%L::date)::timestamp at time zone ''Europe/Rome'' and %I < ((%L::date) + 1)::timestamp at time zone ''Europe/Rome''',
                                   v_datacol, v_dal, v_datacol, v_al);
    end if;
    v_desc := v_desc || format('dal %s al %s su «%s»', v_dal, v_al, v_datacol);
  end if;

  -- (5) i filtri
  if p_scheda ? 'filtri' then
    if jsonb_typeof(p_scheda -> 'filtri') is distinct from 'array' or jsonb_array_length(p_scheda -> 'filtri') > 10 then
      raise exception 'MEMO: «filtri» e'' un elenco di al massimo dieci condizioni.';
    end if;
    for v_el in select * from jsonb_array_elements(p_scheda -> 'filtri') loop
      if jsonb_typeof(v_el) <> 'object' then raise exception 'MEMO: ogni filtro e'' un oggetto con colonna, op e valore.'; end if;
      for v_k in select jsonb_object_keys(v_el) loop
        if not (v_k = any (array['colonna', 'op', 'valore'])) then
          raise exception 'MEMO: il filtro non ammette «%».', left(v_k, 40);
        end if;
      end loop;
      v_col := v_el ->> 'colonna';
      v_tipo := v_cols ->> v_col;
      if v_col is null or v_tipo is null then
        raise exception 'MEMO: la colonna «%» non esiste nella vista «%».', left(coalesce(v_col, ''), 40), v_vista;
      end if;
      v_op := v_el ->> 'op';
      if v_op is null or not (v_op = any (array['=', '<>', '<', '<=', '>', '>=', 'contiene', 'in', 'vuoto', 'non_vuoto'])) then
        raise exception 'MEMO: operatore non ammesso «%».', left(coalesce(v_op, ''), 20);
      end if;
      if v_op = 'vuoto' then
        v_where := v_where || format('%I is null', v_col);
      elsif v_op = 'non_vuoto' then
        v_where := v_where || format('%I is not null', v_col);
      else
        -- i valori: uno solo, oppure un elenco (al massimo venti) per «in»
        if v_op = 'in' then
          if jsonb_typeof(v_el -> 'valore') is distinct from 'array' or jsonb_array_length(v_el -> 'valore') not between 1 and 20 then
            raise exception 'MEMO: «in» vuole un elenco da 1 a 20 valori.';
          end if;
        elsif coalesce(jsonb_typeof(v_el -> 'valore'), '') not in ('string', 'number', 'boolean') then
          raise exception 'MEMO: il valore del filtro su «%» deve essere un testo, un numero o si/no.', v_col;
        end if;
        v_lits := '{}';
        begin
          for v_val in select * from jsonb_array_elements(case when v_op = 'in' then v_el -> 'valore' else jsonb_build_array(v_el -> 'valore') end) loop
            if jsonb_typeof(v_val) not in ('string', 'number', 'boolean') or length(v_val #>> '{}') > 200 then
              raise exception 'MEMO: valore non ammesso (testo, numero o si/no, al massimo 200 caratteri).';
            end if;
            v_lits := v_lits || case v_tipo
              when 'data'    then format('%L::date', (v_val #>> '{}')::date)
              when 'istante' then format('%L::timestamp', (v_val #>> '{}')::timestamp)
              when 'ora'     then format('%L::time', (v_val #>> '{}')::time)
              when 'intero'  then format('%L::integer', (v_val #>> '{}')::integer)
              when 'numero'  then format('%L::numeric', (v_val #>> '{}')::numeric)
              when 'si_no'   then format('%L::boolean', (v_val #>> '{}')::boolean)
              else format('%L', v_val #>> '{}')
            end;
          end loop;
        exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
                    or numeric_value_out_of_range or invalid_parameter_value then
          raise exception 'MEMO: un valore del filtro su «%» non e'' del tipo giusto (%).', v_col, v_tipo;
        end;
        if v_op = 'in' then
          v_where := v_where || format('%s in (%s)', case when v_tipo = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, array_to_string(v_lits, ', '));
        elsif v_op = 'contiene' then
          if v_tipo <> 'testo' then raise exception 'MEMO: «contiene» vale solo per le colonne di testo.'; end if;
          -- i caratteri speciali del like si neutralizzano: si cerca il testo cosi'' com''e''
          v_where := v_where || format('%I ilike %L escape %L', v_col,
                       '%' || regexp_replace(v_el ->> 'valore', '([\\%_])', '\\\1', 'g') || '%', '\');
        else
          v_where := v_where || format('%s %s %s', case when v_tipo = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, v_op, v_lits[1]);
        end if;
        v_desc := v_desc || format('%s %s %s', v_col, v_op, left(case when v_op = 'in' then (v_el -> 'valore')::text else v_el ->> 'valore' end, 60));
      end if;
    end loop;
  end if;

  -- (6) raggruppamenti e misure: se ci sono, la risposta e'' un riepilogo; altrimenti un elenco di righe
  v_aggr := (p_scheda ? 'raggruppa') or (p_scheda ? 'misure');
  if v_aggr then
    if p_scheda ? 'colonne' then
      raise exception 'MEMO: «colonne» vale solo per gli elenchi, non per i riepiloghi.';
    end if;
    if p_scheda ? 'raggruppa' then
      if jsonb_typeof(p_scheda -> 'raggruppa') <> 'array' or jsonb_array_length(p_scheda -> 'raggruppa') > 3 then
        raise exception 'MEMO: «raggruppa» e'' un elenco di al massimo tre colonne.';
      end if;
      for v_el in select * from jsonb_array_elements(p_scheda -> 'raggruppa') loop
        v_per := null;
        if jsonb_typeof(v_el) = 'string' then
          v_col := v_el #>> '{}';
        elsif jsonb_typeof(v_el) = 'object' then
          for v_k in select jsonb_object_keys(v_el) loop
            if not (v_k = any (array['colonna', 'per'])) then raise exception 'MEMO: il raggruppamento non ammette «%».', left(v_k, 40); end if;
          end loop;
          v_col := v_el ->> 'colonna';
          v_per := v_el ->> 'per';
        else
          raise exception 'MEMO: ogni raggruppamento e'' una colonna o {colonna, per}.';
        end if;
        v_tipo := v_cols ->> v_col;
        if v_col is null or v_tipo is null then
          raise exception 'MEMO: la colonna «%» non esiste nella vista «%».', left(coalesce(v_col, ''), 40), v_vista;
        end if;
        if v_per is null then
          v_sel := v_sel || format('%s as %I', case when v_tipo = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, v_col);
          v_alias := v_col;
        else
          if v_tipo not in ('data', 'istante') then raise exception 'MEMO: «per» vale solo per le colonne di data.'; end if;
          if not (v_per = any (array['giorno', 'settimana', 'mese', 'anno', 'giorno_della_settimana'])) then
            raise exception 'MEMO: «per» puo'' essere giorno, settimana, mese, anno o giorno_della_settimana.';
          end if;
          v_base := case when v_tipo = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end;
          v_alias := left(v_col || '_per_' || v_per, 60);
          v_sel := v_sel || (case v_per
            when 'giorno'     then format('(%s)::date as %I', v_base, v_alias)
            when 'settimana'  then format('date_trunc(''week'', %s)::date as %I', v_base, v_alias)
            when 'mese'       then format('date_trunc(''month'', %s)::date as %I', v_base, v_alias)
            when 'anno'       then format('extract(year from %s)::integer as %I', v_base, v_alias)
            else                   format('extract(isodow from %s)::integer as %I', v_base, v_alias)
          end);
        end if;
        if v_alias = any (v_nomi) then raise exception 'MEMO: raggruppamento ripetuto su «%».', v_alias; end if;
        v_nomi := v_nomi || v_alias;
        v_grp := v_grp || (array_length(v_sel, 1))::text;
        v_desc := v_desc || ('raggruppato per ' || v_alias);
      end loop;
    end if;

    if p_scheda ? 'misure' then
      if jsonb_typeof(p_scheda -> 'misure') <> 'array' or jsonb_array_length(p_scheda -> 'misure') not between 1 and 6 then
        raise exception 'MEMO: «misure» e'' un elenco da 1 a 6 calcoli.';
      end if;
      for v_el in select * from jsonb_array_elements(p_scheda -> 'misure') loop
        if jsonb_typeof(v_el) <> 'object' then raise exception 'MEMO: ogni misura e'' un oggetto con fn (e colonna).'; end if;
        for v_k in select jsonb_object_keys(v_el) loop
          if not (v_k = any (array['fn', 'colonna'])) then raise exception 'MEMO: la misura non ammette «%».', left(v_k, 40); end if;
        end loop;
        v_fn := v_el ->> 'fn';
        v_col := v_el ->> 'colonna';
        if v_fn is null or not (v_fn = any (array['conta', 'conta_distinti', 'somma', 'media', 'minimo', 'massimo'])) then
          raise exception 'MEMO: calcolo non ammesso «%». Ammessi: conta, conta_distinti, somma, media, minimo, massimo.', left(coalesce(v_fn, ''), 30);
        end if;
        if v_fn = 'conta' and v_col is null then
          v_alias := 'conta';
          v_sel := v_sel || 'count(*) as conta'::text;
        else
          v_tipo := v_cols ->> v_col;
          if v_col is null or v_tipo is null then
            raise exception 'MEMO: la colonna «%» non esiste nella vista «%».', left(coalesce(v_col, ''), 40), v_vista;
          end if;
          if v_fn in ('somma', 'media') and v_tipo not in ('intero', 'numero') then
            raise exception 'MEMO: «%» vale solo per le colonne numeriche («%» e'' %).', v_fn, v_col, v_tipo;
          end if;
          if v_fn in ('minimo', 'massimo') and v_tipo = 'si_no' then
            raise exception 'MEMO: «%» non vale per le colonne si/no.', v_fn;
          end if;
          v_alias := left(v_fn || '_' || v_col, 60);
          v_sel := v_sel || (case v_fn
            when 'conta'          then format('count(%I) as %I', v_col, v_alias)
            when 'conta_distinti' then format('count(distinct %I) as %I', v_col, v_alias)
            when 'somma'          then format('sum(%I) as %I', v_col, v_alias)
            when 'media'          then format('round(avg(%I), 2) as %I', v_col, v_alias)
            when 'minimo'         then format('min(%s) as %I', case when v_tipo = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, v_alias)
            else                       format('max(%s) as %I', case when v_tipo = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, v_alias)
          end);
        end if;
        if v_alias = any (v_nomi) then raise exception 'MEMO: misura ripetuta «%».', v_alias; end if;
        v_nomi := v_nomi || v_alias;
        v_desc := v_desc || v_alias;
      end loop;
    end if;
  else
    -- un elenco di righe: le colonne chieste, oppure tutte
    if p_scheda ? 'colonne' then
      if jsonb_typeof(p_scheda -> 'colonne') <> 'array' or jsonb_array_length(p_scheda -> 'colonne') not between 1 and 20 then
        raise exception 'MEMO: «colonne» e'' un elenco da 1 a 20 nomi.';
      end if;
      for v_el in select * from jsonb_array_elements(p_scheda -> 'colonne') loop
        v_col := case when jsonb_typeof(v_el) = 'string' then v_el #>> '{}' end;
        if v_col is null or (v_cols ->> v_col) is null then
          raise exception 'MEMO: la colonna «%» non esiste nella vista «%».', left(coalesce(v_col, ''), 40), v_vista;
        end if;
        if v_col = any (v_nomi) then raise exception 'MEMO: colonna ripetuta «%».', v_col; end if;
        v_nomi := v_nomi || v_col;
        v_sel := v_sel || format('%s as %I', case when v_cols ->> v_col = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, v_col);
      end loop;
    else
      for v_col in select k from jsonb_object_keys(v_cols) k loop
        v_nomi := v_nomi || v_col;
        v_sel := v_sel || format('%s as %I', case when v_cols ->> v_col = 'istante' then format('(%I at time zone ''Europe/Rome'')', v_col) else format('%I', v_col) end, v_col);
      end loop;
    end if;
  end if;

  -- (7) l'ordine: solo su nomi che escono davvero (in un elenco, anche su una colonna della vista)
  if p_scheda ? 'ordina' then
    if jsonb_typeof(p_scheda -> 'ordina') <> 'array' or jsonb_array_length(p_scheda -> 'ordina') > 3 then
      raise exception 'MEMO: «ordina» e'' un elenco di al massimo tre voci.';
    end if;
    for v_el in select * from jsonb_array_elements(p_scheda -> 'ordina') loop
      if jsonb_typeof(v_el) <> 'object' then raise exception 'MEMO: ogni ordinamento e'' un oggetto con colonna e verso.'; end if;
      for v_k in select jsonb_object_keys(v_el) loop
        if not (v_k = any (array['colonna', 'verso'])) then raise exception 'MEMO: l''ordinamento non ammette «%».', left(v_k, 40); end if;
      end loop;
      v_col := v_el ->> 'colonna';
      v_dir := coalesce(v_el ->> 'verso', 'su');
      if v_dir not in ('su', 'giu') then raise exception 'MEMO: il verso e'' «su» o «giu».'; end if;
      if v_col is null or not (v_col = any (v_nomi) or (not v_aggr and (v_cols ->> v_col) is not null)) then
        raise exception 'MEMO: non si puo'' ordinare per «%»: non e'' tra le colonne della risposta.', left(coalesce(v_col, ''), 40);
      end if;
      v_ord := v_ord || format('%I %s nulls last', v_col, case when v_dir = 'giu' then 'desc' else 'asc' end);
    end loop;
  elsif v_aggr then
    if array_length(v_grp, 1) is not null then
      v_ord := (select array_agg(g || ' asc nulls last') from unnest(v_grp) g);
    end if;
  elsif v_datacol is not null then
    v_ord := array[format('%I desc nulls last', v_datacol)];
  end if;

  -- (8) il limite
  if p_scheda ? 'limite' then
    if jsonb_typeof(p_scheda -> 'limite') <> 'number' or (p_scheda ->> 'limite') !~ '^[0-9]+$' or (p_scheda ->> 'limite')::numeric < 1 then
      raise exception 'MEMO: il limite e'' un numero intero da 1 a %.', c_limite_massimo;
    end if;
    v_limite := least((p_scheda ->> 'limite')::numeric, c_limite_massimo)::integer;
  end if;

  -- (9) la domanda, composta SOLO con nomi del catalogo e valori gia'' convertiti
  v_sql := 'select ' || array_to_string(v_sel, ', ')
        || ' from memo_lettura.' || quote_ident('memo_v_' || v_vista)
        || case when array_length(v_where, 1) > 0 then ' where ' || array_to_string(v_where, ' and ') else '' end
        || case when array_length(v_grp, 1) > 0 then ' group by ' || array_to_string(v_grp, ', ') else '' end
        || case when array_length(v_ord, 1) > 0 then ' order by ' || array_to_string(v_ord, ', ') else '' end
        || ' limit ' || (v_limite + 1);

  -- (10) DA QUI SI LEGGE COME `memo_lettore`, e non si torna indietro (niente `reset role`)
  -- (`set_config('role', ..., true)` e non il comando `set local role`: il comando e' vietato dentro una funzione `stable`, la funzione no)
  perform set_config('role', 'memo_lettore', true);

  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (%s) t', v_sql) into v_righe;
  v_n := jsonb_array_length(v_righe);
  if v_n > v_limite then
    select jsonb_agg(e order by i) into v_righe
      from jsonb_array_elements(v_righe) with ordinality x(e, i) where i <= v_limite;
  end if;

  return jsonb_build_object(
    'vista', v_vista,
    'descrizione', array_to_string(v_desc, '; '),
    'colonne', to_jsonb(v_nomi),
    'quante', least(v_n, v_limite),
    'troncato', v_n > v_limite,
    'limite', v_limite,
    'righe', v_righe);
end;
$fn$;
comment on function public.memo_interroga(jsonb) is
  'La porta della lettura libera di MEMO (L2, 30/11/2026): una scheda (vista, dal/al, filtri, raggruppa, misure, ordina, limite) diventa una domanda composta con soli nomi del catalogo, eseguita come memo_lettore (sola lettura), massimo 200 righe. Solo il titolare. Non scrive e non tiene registro: lo tiene chi chiama.';
revoke all on function public.memo_interroga(jsonb) from public, anon, authenticated;
grant execute on function public.memo_interroga(jsonb) to authenticated;

-- ============================================================================
-- VERIFICA — si annulla da sola, niente residui
-- ============================================================================
do $verifica$
declare
  v_foto  jsonb;
  v_ent   uuid;
  v_nome  text;
  v_tit   uuid;
  v_c     uuid;
  v_ids   text[] := '{}';
  v_r     jsonb;
  v_n     integer;
  v_s     jsonb;
  v_msg   text;
  v_esito text;
  v_prove jsonb[];
  v_i     integer;
  v_tot   numeric;
begin
  -- (0) la porta e' di chi puo' passare al ruolo: l'accesso da fuori arriva da `authenticator`
  if not pg_has_role('authenticator', 'memo_lettore', 'SET') then
    raise exception 'VERIFICA (0): authenticator non puo'' passare a memo_lettore: la porta non funzionerebbe da fuori.';
  end if;

  v_foto := foto_righe();
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  if v_tit is null then
    raise notice 'Verifica: nessun titolare in questo database, le prove della porta sono state saltate.';
    return;
  end if;
  select id, name into v_ent, v_nome from entities where entity_type = 'srls' limit 1;
  if v_ent is null then
    raise notice 'Verifica: nessuna societa'' in questo database, le prove della porta sono state saltate.';
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  -- (1) il catalogo: dieci viste, nessun id vero, nessuna colonna vietata
  v_r := public.memo_catalogo();
  if (select count(*) from jsonb_object_keys(v_r -> 'viste')) < 10 then
    raise exception 'VERIFICA (1): il catalogo doveva avere almeno dieci viste.';
  end if;
  if v_r::text like '%riga_id%' then raise exception 'VERIFICA (1): il catalogo mostra riga_id.'; end if;
  if (v_r -> 'viste' -> 'conti_sala' ->> 'colonna_data') is distinct from 'serata' then
    raise exception 'VERIFICA (1): la colonna di data dei conti di sala non e'' «serata».';
  end if;

  -- (2) un conto consumato a fine novembre 1995 e incassato a inizio dicembre 1995: la porta lo vede nel giorno dell'incasso
  insert into orders (entity_id, table_label, coperti, coperto_unit_price)
  values (v_ent, '__VERIFICA__ interroga', 2, 0) returning id into v_c;
  insert into order_items (order_id, free_text_name, destination, quantity, unit_price, sent_at)
  values (v_c, 'VERIFICA piatto', 'cucina', 2, 10, now());
  perform close_order_deferred(v_c);
  perform incassa_conto_differito(v_c, 'contante');
  update orders set closed_at = timestamptz '1995-11-28 12:00+00', incassato_il = timestamptz '1995-12-03 12:00+00' where id = v_c;

  -- DOMANDA 2: «quanto ho incassato il 3 dicembre 1995?»
  v_r := public.memo_interroga(jsonb_build_object('vista', 'incassi_giornalieri', 'dal', '1995-12-03', 'al', '1995-12-03',
           'misure', jsonb_build_array(jsonb_build_object('fn', 'somma', 'colonna', 'incassato'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'somma_incassato')::numeric is distinct from 20 then
    raise exception 'VERIFICA (2): la somma incassata non e'' 20: %', v_r;
  end if;
  -- e coincide con la quadratura della pagina, giorno per giorno
  select coalesce(sum(q.incassato), 0) into v_tot from quadratura_fiscale_per_giorno(v_ent, date '1995-12-03', date '1995-12-03') q;
  if v_tot is distinct from (v_r -> 'righe' -> 0 ->> 'somma_incassato')::numeric then
    raise exception 'VERIFICA (2): la porta (%) e la quadratura della pagina (%) non coincidono.', v_r -> 'righe' -> 0 ->> 'somma_incassato', v_tot;
  end if;
  -- nel giorno del consumo non c'e' niente
  v_r := public.memo_interroga(jsonb_build_object('vista', 'incassi_giornalieri', 'dal', '1995-11-28', 'al', '1995-11-28'));
  reset role;
  if jsonb_array_length(v_r -> 'righe') <> 0 then raise exception 'VERIFICA (2): c''e'' un incasso nel giorno del consumo: %', v_r; end if;
  -- elenco con filtro di testo e colonne scelte
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conti_sala', 'dal', '1995-12-01', 'al', '1995-12-10',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'tavolo', 'op', 'contiene', 'valore', 'interroga')),
           'colonne', jsonb_build_array('tavolo', 'incasso', 'serata', 'serata_consumo')));
  reset role;
  if jsonb_array_length(v_r -> 'righe') <> 1 or (v_r -> 'righe' -> 0 ->> 'serata_consumo') <> '1995-11-28' then
    raise exception 'VERIFICA (2): l''elenco filtrato non ha dato il conto di prova: %', v_r;
  end if;

  -- DOMANDA 1: «che prenotazioni ho nei prossimi trenta giorni, per giorno della settimana?»
  v_r := public.memo_interroga(jsonb_build_object('vista', 'prenotazioni', 'dal', current_date, 'al', current_date + 30,
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'conta', 'op', '=', 'valore', true)),
           'raggruppa', jsonb_build_array(jsonb_build_object('colonna', 'data_prenotazione', 'per', 'giorno_della_settimana')),
           'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'), jsonb_build_object('fn', 'somma', 'colonna', 'persone'))));
  reset role;
  if jsonb_typeof(v_r -> 'righe') <> 'array' then raise exception 'VERIFICA (domanda 1): risposta senza righe.'; end if;
  -- il totale per giorno della settimana coincide con la tabella
  select coalesce(sum((e ->> 'conta')::integer), 0) into v_n from jsonb_array_elements(v_r -> 'righe') e;
  if v_n <> (select count(*) from reservations r
              where r.status in ('confermata', 'richiesta_in_attesa') and r.reservation_date between current_date and current_date + 30) then
    raise exception 'VERIFICA (domanda 1): le prenotazioni contate dalla porta (%) non sono quelle della tabella.', v_n;
  end if;

  -- DOMANDA 3: «quanti dipendenti ho e che ruolo hanno?» (anagrafica: nessun intervallo)
  v_r := public.memo_interroga(jsonb_build_object('vista', 'personale',
           'raggruppa', jsonb_build_array('ruolo'), 'misure', jsonb_build_array(jsonb_build_object('fn', 'conta'))));
  reset role;
  select coalesce(sum((e ->> 'conta')::integer), 0) into v_n from jsonb_array_elements(v_r -> 'righe') e;
  if v_n <> (select count(*) from memo_lettura.memo_v_personale) then
    raise exception 'VERIFICA (domanda 3): i dipendenti contati dalla porta (%) non sono quelli della vista.', v_n;
  end if;

  -- (3) il limite: si chiedono centomila righe e ne arrivano al massimo 200
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conti_sala', 'dal', current_date - 1800, 'al', current_date, 'limite', 100000));
  reset role;
  if (v_r ->> 'limite')::integer <> 200 or jsonb_array_length(v_r -> 'righe') > 200 then
    raise exception 'VERIFICA (3): il limite di 200 righe non regge: %', v_r ->> 'limite';
  end if;

  -- (4) RICHIESTE MALEVOLE: tutte rifiutate con un messaggio «MEMO: ...», e nessun danno
  v_prove := array[
    jsonb_build_object('vista', 'orders; drop table orders'),
    jsonb_build_object('vista', 'public.orders', 'dal', '2026-01-01', 'al', '2026-01-02'),
    jsonb_build_object('vista', 'net.http_request_queue'),
    jsonb_build_object('vista', 'personale', 'colonne', jsonb_build_array('riga_id')),
    jsonb_build_object('vista', 'personale', 'colonne', jsonb_build_array('nome from memo_lettura.memo_v_personale; delete from orders; --')),
    jsonb_build_object('vista', 'personale', 'filtri', jsonb_build_array(jsonb_build_object('colonna', 'nome', 'op', '= ''x'' or 1=1 --', 'valore', 'x'))),
    jsonb_build_object('vista', 'personale', 'sql', 'select * from auth.users'),
    jsonb_build_object('vista', 'personale', 'misure', jsonb_build_array(jsonb_build_object('fn', 'pg_sleep(10)', 'colonna', 'nome'))),
    jsonb_build_object('vista', 'conti_sala'),
    jsonb_build_object('vista', 'conti_sala', 'dal', '1900-01-01', 'al', '2100-01-01'),
    jsonb_build_object('vista', 'personale', 'filtri', jsonb_build_array(jsonb_build_object('colonna', 'nome', 'op', 'in'))),
    jsonb_build_object('vista', 'personale', 'filtri', jsonb_build_array(jsonb_build_object('colonna', 'nome', 'op', '=', 'valore', null))),
    jsonb_build_object('vista', 'personale', 'filtri', 'x'),
    jsonb_build_object('vista', 'personale', 'limite', -5),
    jsonb_build_object('vista', 'conti_sala', 'dal', 'infinity', 'al', '2026-01-01'),
    jsonb_build_object('vista', 'personale', 'filtri', jsonb_build_array(jsonb_build_object('colonna', 'nome', 'op', 'contiene', 'valore', repeat('a', 500)))),
    jsonb_build_object('vista', 'personale', 'ordina', jsonb_build_array(jsonb_build_object('colonna', '1; select pg_sleep(10)', 'verso', 'su'))),
    jsonb_build_object('vista', 'personale', 'raggruppa', jsonb_build_array(jsonb_build_object('colonna', 'ruolo', 'per', 'giorno'))),
    jsonb_build_object('vista', 'personale', 'misure', jsonb_build_array(jsonb_build_object('fn', 'somma', 'colonna', 'nome')))
  ];
  for v_i in 1 .. array_length(v_prove, 1) loop
    v_esito := 'ESEGUITA';
    begin
      v_r := public.memo_interroga(v_prove[v_i]);
    exception when others then
      get stacked diagnostics v_msg = message_text;
      v_esito := case when v_msg like 'MEMO:%' then 'rifiutata' else 'ERRORE: ' || v_msg end;
    end;
    reset role;
    if v_esito <> 'rifiutata' then
      raise exception 'VERIFICA (4): la richiesta malevola % non e'' stata rifiutata bene: % (%)', v_i, v_esito, v_prove[v_i];
    end if;
  end loop;

  -- (4b) un testo con l'apice, per una colonna di testo, e' un DATO: nessun errore e nessun danno
  v_n := (select count(*) from orders);
  v_r := public.memo_interroga(jsonb_build_object('vista', 'personale',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'nome', 'op', '=', 'valore', 'x''; delete from orders; --'))));
  reset role;
  if jsonb_array_length(v_r -> 'righe') <> 0 or (select count(*) from orders) <> v_n then
    raise exception 'VERIFICA (4b): il testo con l''apice non e'' stato trattato come un dato.';
  end if;
  -- e «contiene» tratta % e _ come lettere: «V_R» NON trova «__VERIFICA__», che invece si trova scrivendolo tale e quale
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conti_sala', 'dal', '1995-12-01', 'al', '1995-12-10',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'tavolo', 'op', 'contiene', 'valore', 'V_R'))));
  reset role;
  if jsonb_array_length(v_r -> 'righe') <> 0 then raise exception 'VERIFICA (4b): il trattino basso e'' stato trattato come un jolly.'; end if;
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conti_sala', 'dal', '1995-12-01', 'al', '1995-12-10',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'tavolo', 'op', 'contiene', 'valore', '__VERIFICA__'))));
  reset role;
  if jsonb_array_length(v_r -> 'righe') <> 1 then raise exception 'VERIFICA (4b): il testo scritto tale e quale non e'' stato trovato.'; end if;
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conti_sala', 'dal', '1995-12-01', 'al', '1995-12-10',
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'tavolo', 'op', 'contiene', 'valore', '%'))));
  reset role;
  if jsonb_array_length(v_r -> 'righe') <> 0 then raise exception 'VERIFICA (4b): il segno %% e'' stato trattato come un jolly.'; end if;
  -- le ore escono in ora di Roma: chiuso_il del conto di prova (28/11/1995 12:00 UTC) sono le 13:00 a Roma
  v_r := public.memo_interroga(jsonb_build_object('vista', 'conti_sala', 'dal', '1995-12-01', 'al', '1995-12-10',
           'colonne', jsonb_build_array('chiuso_il', 'incassato_il'),
           'filtri', jsonb_build_array(jsonb_build_object('colonna', 'tavolo', 'op', 'contiene', 'valore', '__VERIFICA__'))));
  reset role;
  if (v_r -> 'righe' -> 0 ->> 'chiuso_il') not like '1995-11-28T13:00:00%' then
    raise exception 'VERIFICA (4b): chiuso_il non e'' in ora di Roma: %', v_r -> 'righe' -> 0 ->> 'chiuso_il';
  end if;

  -- (5) chi non e' titolare non entra
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  v_esito := 'ESEGUITA';
  begin
    v_r := public.memo_interroga(jsonb_build_object('vista', 'personale'));
  exception when others then
    get stacked diagnostics v_msg = message_text;
    v_esito := case when v_msg like 'MEMO:%' then 'rifiutata' else 'ERRORE: ' || v_msg end;
  end;
  reset role;
  if v_esito <> 'rifiutata' then raise exception 'VERIFICA (5): un non titolare e'' entrato: %', v_esito; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);

  -- (6) la porta non e' aperta a nessuno tranne gli utenti collegati
  if has_function_privilege('anon', 'public.memo_interroga(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.memo_catalogo()', 'execute') then
    raise exception 'VERIFICA (6): la porta e'' aperta ad anon.';
  end if;
  if has_function_privilege('memo_lettore', 'public.memo_interroga(jsonb)', 'execute') then
    raise exception 'VERIFICA (6): memo_lettore puo'' eseguire la porta: potrebbe richiamarla da dentro.';
  end if;

  -- Pulizia: per identificativo, dentro l'ordine giusto.
  v_ids := array[v_c::text]
        || coalesce((select array_agg(id::text) from order_items where order_id = v_c), '{}')
        || coalesce((select array_agg(id::text) from order_payments where order_id = v_c), '{}')
        || coalesce((select array_agg(id::text) from chiusure_in_seguito where order_id = v_c), '{}');
  alter table order_items disable trigger trg_riga_servita;
  perform set_config('borgo58.pulizia_registro', '1', true);
  delete from chiusure_in_seguito where order_id = v_c;
  perform set_config('borgo58.pulizia_registro', '', true);
  delete from anomalie_scarico where order_id = v_c;
  delete from stock_consumptions where order_id = v_c;
  delete from order_items where order_id = v_c;
  delete from order_payments where order_id = v_c;
  delete from orders where id = v_c;
  alter table order_items enable trigger trg_riga_servita;
  delete from deleted_records where record_id = any(v_ids);

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica della porta memo_interroga');
  raise notice 'verifica: la porta memo_interroga risponde alle tre domande, rifiuta le richieste malevole e legge solo da memo_lettore';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261130000006', 'memo_interroga')
on conflict (version) do nothing;
