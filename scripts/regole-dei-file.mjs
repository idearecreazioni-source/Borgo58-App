// LE REGOLE DEI FILE DEL DEPOSITO DOCUMENTI, da rimettere dopo un ripristino di Prova (29/11/2026).
//
// Stanno su `storage.objects` (della piattaforma, non dentro la copia) e usano `is_titolare()` di `public`: quando il
// ripristino fa `drop schema public cascade`, spariscono. Sono le stesse di
// `supabase/migrations/20260910000003_il_deposito_dei_documenti_riapre.sql`; la prova
// `tests/unita/regole-dei-file-prova.test.js` verifica che i quattro nomi e le quattro regole coincidano.
//
// Solo il titolare legge, carica, cambia e toglie file del bucket `documents`; nessun altro ruolo ne ha una.
export const NOMI_REGOLE_DEI_FILE = [
  "documents_select_titolare",
  "documents_insert_titolare",
  "documents_update_titolare",
  "documents_delete_titolare",
];

export const REGOLE_DEI_FILE = `
drop policy if exists documents_select_titolare on storage.objects;
drop policy if exists documents_insert_titolare on storage.objects;
drop policy if exists documents_update_titolare on storage.objects;
drop policy if exists documents_delete_titolare on storage.objects;
create policy documents_select_titolare on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (select is_titolare()));
create policy documents_insert_titolare on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (select is_titolare()));
create policy documents_update_titolare on storage.objects for update to authenticated
  using (bucket_id = 'documents' and (select is_titolare()))
  with check (bucket_id = 'documents' and (select is_titolare()));
create policy documents_delete_titolare on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (select is_titolare()));
`;
