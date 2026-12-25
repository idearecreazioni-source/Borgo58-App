// «Da sistemare» — promemoria presi dal telefono (25/12/2026).
//
// 🔴 NON È CONTABILITÀ: una foto e/o due righe. Non registra niente, e la
//    foto NON passa da MEMO: la leggerà quando Alessio aprirà la voce.
//
// ⚠️ Prima il file, poi la riga: un file orfano lo trova
//    `npm run deposito:orfani`, una riga che nomina un file mai caricato
//    non si apre.

import { supabase } from "../supabase";

const BUCKET = "documents";

export async function listDaSistemare() {
  const { data, error } = await supabase
    .from("da_sistemare")
    .select("id, testo, foto_path, creata_il")
    .eq("stato", "aperta")
    .order("creata_il", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function contaDaSistemare() {
  const { count, error } = await supabase
    .from("da_sistemare")
    .select("id", { count: "exact", head: true })
    .eq("stato", "aperta");
  if (error) throw error;
  return count ?? 0;
}

function blobDaBase64(base64, tipo) {
  const binario = atob(base64);
  const byte = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) byte[i] = binario.charCodeAt(i);
  return new Blob([byte], { type: tipo });
}

/**
 * Salva un promemoria. `chiave` si genera UNA volta per promemoria e si
 * ripassa a ogni «Riprova»: il database non scrive due righe, e il file
 * (che porta il nome della chiave) si sovrascrive invece di raddoppiare.
 */
export async function annotaDaSistemare({ chiave, testo, pronta }) {
  if (pronta?.base64) {
    const tipo = pronta.tipo || "image/jpeg";
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(`da-sistemare/${chiave}.jpg`, blobDaBase64(pronta.base64, tipo), {
        upsert: true,
        contentType: tipo,
      });
    if (error) throw new Error("Non sono riuscito a conservare la foto: " + error.message);
  }
  const { data, error } = await supabase.rpc("annota_da_sistemare", {
    p_chiave: chiave,
    p_testo: testo ?? "",
    p_ha_foto: Boolean(pronta?.base64),
  });
  if (error) throw error;
  return data;
}

export async function urlFotoDaSistemare(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
