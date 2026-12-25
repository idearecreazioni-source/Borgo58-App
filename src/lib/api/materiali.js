import { supabase } from "../supabase";
import { eseguiOperazione } from "../operazioni";

// Il materiale ritirato a nome dell'impresa e non ancora pagato. Non è
// contabilità: si scrive solo da queste due funzioni del database.

export async function listMateriali() {
  const { data, error } = await supabase
    .from("materiali_ritirati")
    .select("id, da_sistemare_id, data, descrizione, importo_ivato, piano_voce_id, fattura_id")
    .order("data", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listVociDelPiano() {
  const { data, error } = await supabase
    .from("piano_voci")
    .select("id, madre_id, gruppo, descrizione, importo_ivato, archiviata_il")
    .order("gruppo")
    .order("ordine");
  if (error) throw error;
  return data ?? [];
}

export async function listFatturePerMateriali() {
  const { data, error } = await supabase
    .from("supplier_invoices")
    .select("id, invoice_number, invoice_date, amount, suppliers(name), note_credito!note_credito_fattura_id_fkey(importo)")
    .order("invoice_date", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Collega le righe alla fattura finale; con `fatturaId` null le scollega. */
export async function collegaMateriali(ids, fatturaId) {
  const { error } = await supabase.rpc("collega_materiali_a_fattura", {
    p_materiali: ids,
    p_fattura: fatturaId,
  });
  if (error) throw error;
}

// Toccano due tabelle (materiale e promemoria): passano dal corridoio.
export async function registraMateriale({ promemoriaId, data, descrizione, importo, voceId }) {
  await eseguiOperazione("registra_materiale_ritirato", {
    p_promemoria: promemoriaId,
    p_data: data,
    p_descrizione: descrizione,
    p_importo: importo,
    p_voce: voceId,
  });
}

export async function togliMateriale(id) {
  await eseguiOperazione("togli_materiale_ritirato", { p_id: id });
}
