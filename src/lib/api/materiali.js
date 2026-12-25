import { supabase } from "../supabase";

// Il materiale ritirato a nome dell'impresa e non ancora pagato. Non è
// contabilità: si scrive solo da queste due funzioni del database.

export async function listMateriali() {
  const { data, error } = await supabase
    .from("materiali_ritirati")
    .select("id, da_sistemare_id, data, descrizione, importo_ivato, piano_voce_id")
    .order("data", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listVociDelPiano() {
  const { data, error } = await supabase
    .from("piano_voci")
    .select("id, gruppo, descrizione, importo_ivato, archiviata_il")
    .order("gruppo")
    .order("ordine");
  if (error) throw error;
  return data ?? [];
}

export async function registraMateriale({ promemoriaId, data, descrizione, importo, voceId }) {
  const { error } = await supabase.rpc("registra_materiale_ritirato", {
    p_promemoria: promemoriaId,
    p_data: data,
    p_descrizione: descrizione,
    p_importo: importo,
    p_voce: voceId,
  });
  if (error) throw error;
}

export async function togliMateriale(id) {
  const { error } = await supabase.rpc("togli_materiale_ritirato", { p_id: id });
  if (error) throw error;
}
