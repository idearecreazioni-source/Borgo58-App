-- Revisione del 9/12, punto 7: due controlli potevano tacere anche da rotti.
--  1) Revisione di MEMO del lunedì: se più di metà delle letture non si rifà, parte
--     l'avviso.
--  2) Promemoria dell'Agenda: se un promemoria va in errore, parte l'avviso, al
--     massimo uno al giorno.
-- ⚠️ Il battito del lavoro si lascia comunque: senza, la sentinella manderebbe un
--    secondo avviso ogni ora, e falso (gli altri promemoria partono).
-- Si aggiunge al corpo VIVO delle due funzioni: ogni aggancio deve esserci una volta sola.

do $modifica$
declare
  v_def text;
  v_passo record;
begin
  for v_passo in
    select * from (values
      (1, 'public.lancia_revisione_memo(boolean)', 'v_non_rifatte',
        E'  v_dive   integer := 0;\n',
        E'  v_dive   integer := 0;\n  v_non_rifatte integer := 0;\n'),
      (2, 'public.lancia_revisione_memo(boolean)', 'v_non_rifatte := v_non_rifatte + 1',
        E'      v_tot := v_tot + 1;\n',
        E'      v_tot := v_tot + 1;\n      if r.esito = ''non_rifatta'' then v_non_rifatte := v_non_rifatte + 1; end if;\n'),
      (3, 'public.lancia_revisione_memo(boolean)', 'la revisione che non ha riletto',
        E'  insert into stato_lavori (nome, ultimo_successo) values (''memo_revisione'', now())',
        E'  -- la revisione che non ha riletto la metà delle letture lo dice\n'
        || E'  if v_non_rifatte * 2 > v_tot then\n'
        || E'    perform segnala_allarme(\n'
        || E'      ''memo_revisione_errore'',\n'
        || E'      ''La revisione di MEMO non è riuscita a rifare '' || v_non_rifatte || '' letture su '' || v_tot || '': quelle risposte non sono state controllate.'');\n'
        || E'  end if;\n\n'
        || E'  insert into stato_lavori (nome, ultimo_successo) values (''memo_revisione'', now())'),
      (4, 'public.send_due_task_reminders()', 'v_errori integer',
        E'  v_fermi  integer;\n',
        E'  v_fermi  integer;\n  v_errori integer := 0;\n  v_errore text;\n'),
      (5, 'public.send_due_task_reminders()', 'v_errori := v_errori + 1',
        E'      raise warning ''Promemoria %: % '', r.id, sqlerrm;\n',
        E'      raise warning ''Promemoria %: % '', r.id, sqlerrm;\n      v_errori := v_errori + 1;\n      v_errore := sqlerrm;\n'),
      (6, 'public.send_due_task_reminders()', 'promemoria_in_errore',
        E'  insert into stato_lavori (nome, ultimo_successo) values (''promemoria_agenda'', now())',
        E'  if v_errori > 0 and not exists (select 1 from allarmi where tipo = ''promemoria_in_errore''\n'
        || E'                                 and creato_il > now() - interval ''24 hours'') then\n'
        || E'    perform segnala_allarme(\n'
        || E'      ''promemoria_in_errore'',\n'
        || E'      ''Promemoria dell''''Agenda che vanno in errore e non partono: '' || v_errori || ''.'',\n'
        || E'      jsonb_build_object(''quanti'', v_errori, ''errore'', left(v_errore, 300)));\n'
        || E'  end if;\n\n'
        || E'  insert into stato_lavori (nome, ultimo_successo) values (''promemoria_agenda'', now())')
    ) as p(ordine, funzione, segno, ancora, nuovo)
    order by ordine
  loop
    v_def := replace(pg_get_functiondef(v_passo.funzione::regprocedure), E'\r', '');
    if position(v_passo.segno in v_def) > 0 then continue; end if;
    if (length(v_def) - length(replace(v_def, v_passo.ancora, ''))) / length(v_passo.ancora) <> 1 then
      raise exception 'Passo %: % non ha l''aggancio atteso, confronta il corpo vivo.', v_passo.ordine, v_passo.funzione;
    end if;
    execute replace(v_def, v_passo.ancora, v_passo.nuovo);
  end loop;
end $modifica$;

do $verifica$
declare
  v_rev text := pg_get_functiondef('public.lancia_revisione_memo(boolean)'::regprocedure);
  v_pro text := pg_get_functiondef('public.send_due_task_reminders()'::regprocedure);
begin
  if v_rev not like '%v_non_rifatte * 2 > v_tot%' or v_rev not like '%v_non_rifatte := v_non_rifatte + 1%' then
    raise exception 'VERIFICA: la revisione di MEMO puo'' ancora tacere.';
  end if;
  if v_pro not like '%v_errori := v_errori + 1%' or v_pro not like '%promemoria_in_errore%' then
    raise exception 'VERIFICA: i promemoria in errore tacciono ancora.';
  end if;
  if has_function_privilege('authenticated', 'public.send_due_task_reminders()', 'execute')
     or has_function_privilege('authenticated', 'public.lancia_revisione_memo(boolean)', 'execute') then
    raise exception 'VERIFICA: un lavoro programmato e'' tornato chiamabile da fuori.';
  end if;
end $verifica$;

insert into applied_migrations (version, name)
values ('20261210000006', 'i_controlli_che_tacevano')
on conflict do nothing;
