import { supabase } from "../supabase";

// Abbinamenti preparazione–piatto (02/01/2027): solo il titolare, lo dice il database.
const esito = ({ data, error }) => {
  if (error) throw error;
  return data;
};

/** Quelli di una ricetta, col nome dell'altra. `latoPreparazione` dice da che parte si guarda. */
export async function listAbbinamenti(recipeId, latoPreparazione) {
  const mio = latoPreparazione ? "preparazione_id" : "piatto_id";
  const altro = latoPreparazione ? "piatto_id" : "preparazione_id";
  const righe = esito(
    await supabase
      .from("abbinamenti_ricetta")
      .select(`id, nota, stato, altro:${altro}(id, name)`)
      .eq(mio, recipeId)
      .order("created_at"),
  );
  return righe ?? [];
}

export async function aggiungiAbbinamento(dati) {
  esito(await supabase.from("abbinamenti_ricetta").insert(dati));
}
export async function aggiornaAbbinamento(id, dati) {
  esito(await supabase.from("abbinamenti_ricetta").update(dati).eq("id", id).select("id").single());
}
export async function togliAbbinamento(id) {
  esito(await supabase.from("abbinamenti_ricetta").delete().eq("id", id).select("id").single());
}
