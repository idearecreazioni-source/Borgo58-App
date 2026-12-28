-- =====================================================================
-- MEMO: LA CASSA SI CERCA ANCHE NELLE NOTE — 28/12/2026
-- =====================================================================
-- «Quanto ho speso per <persona>» rispondeva in difetto: il nome di un movimento puo' stare in `note` e non nella
-- descrizione, e `memo_leggi_cassa` non cercava li' ne' restituiva la nota. Ora cerca anche nelle note e le restituisce.
-- La vista della lettura libera (`memo_v_prima_nota`) resta senza note, come decisa il 30/11.
--
-- rete-portieri: 20261228000003 chiama memo_leggi_cassa — la verifica impersona il titolare prima della lettura.
--
-- Idempotente, con verifica finale annullata (zero residui).
-- =====================================================================

create or replace function pg_temp.sostituisci(p_funzione regprocedure, p_prima text, p_dopo text)
returns void language plpgsql as $$
declare
  v_def   text := replace(pg_get_functiondef(p_funzione), chr(13), '');
  v_prima text := replace(p_prima, chr(13), '');
  v_dopo  text := replace(p_dopo, chr(13), '');
begin
  if position(v_dopo in v_def) > 0 then
    return;
  end if;
  if position(v_prima in v_def) = 0 then
    raise exception 'In % non c''e'' il pezzo da sostituire: %', p_funzione, p_prima;
  end if;
  execute replace(v_def, v_prima, v_dopo);
end $$;

select pg_temp.sostituisci('public.memo_leggi_cassa(text)'::regprocedure,
  'm.business_purpose as descrizione, m.mezzo as mezzo,',
  'm.business_purpose as descrizione, m.note as nota, m.mezzo as mezzo,');
select pg_temp.sostituisci('public.memo_leggi_cassa(text)'::regprocedure,
  'or coalesce(c.label, '''') ilike ''%'' || p_cerca || ''%''',
  'or coalesce(c.label, '''') ilike ''%'' || p_cerca || ''%'' or coalesce(m.note, '''') ilike ''%'' || p_cerca || ''%''');
select pg_temp.sostituisci('public.memo_leggi_cassa(text)'::regprocedure,
  '''descrizione'', p.descrizione, ''mezzo'', p.mezzo,',
  '''descrizione'', p.descrizione, ''nota'', p.nota, ''mezzo'', p.mezzo,');

-- Verifica: un nome scritto solo nella nota si trova, conta nel totale e torna indietro. Annulla tutto.
do $verifica$
declare
  v_foto jsonb := foto_righe();
  v_tit  uuid;
  v_ent  uuid;
  v_n    integer;
  v_tot  numeric;
  v_note integer;
begin
  select user_id into v_tit from user_roles where role = 'titolare' limit 1;
  select id into v_ent from entities where entity_type = 'srls' limit 1;
  if v_tit is null or v_ent is null then
    raise notice 'Verifica: manca un titolare o una societa'' in questo database, le prove sono state saltate.';
    return;
  end if;

  begin
    insert into cash_movements (entity_id, direction, amount, movement_date, business_purpose, note)
    values (v_ent, 'uscita', 30, date '1995-12-05', 'ZZVERIFICANOTE descrizione', null),
           (v_ent, 'uscita', 70, date '1995-12-06', 'ZZ altro', 'pagato a ZZVERIFICANOTE');
    perform set_config('request.jwt.claims', json_build_object('sub', v_tit, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*), max(totale), count(*) filter (where dati ->> 'nota' like '%ZZVERIFICANOTE%')
      into v_n, v_tot, v_note
      from memo_leggi_cassa('zzverificanote');
    reset role;
    if v_n <> 2 or v_tot is distinct from -100 or v_note <> 1 then
      raise exception 'VERIFICA: righe %, totale %, note %: attese 2, -100, 1.', v_n, v_tot, v_note;
    end if;
    raise exception using errcode = 'ZZ001', message = 'annulla';
  exception when sqlstate 'ZZ001' then
    null;
  end;

  perform set_config('request.jwt.claims', null, true);
  perform pretendi_nessun_residuo(v_foto, 'la verifica delle note di cassa di MEMO');
  raise notice 'verifica: la cassa di MEMO trova i nomi scritti nelle note';
end $verifica$;

insert into applied_migrations (version, name)
values ('20261228000003', 'memo_cassa_legge_le_note') on conflict (version) do nothing;
