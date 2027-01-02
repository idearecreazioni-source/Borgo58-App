import { supabase } from "../supabase";

// I commenti con la data su bozze e ispirazioni (02/01/2027).
const esito = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export async function listCommenti(bozzaId) {
  return (
    esito(
      await supabase
        .from("bozza_commenti")
        .select("id, il, testo")
        .eq("bozza_id", bozzaId)
        .order("created_at"),
    ) ?? []
  );
}
export async function aggiungiCommento(bozzaId, testo) {
  esito(await supabase.from("bozza_commenti").insert({ bozza_id: bozzaId, testo }));
}
export async function correggiCommento(id, testo) {
  esito(await supabase.from("bozza_commenti").update({ testo }).eq("id", id).select("id").single());
}
export async function togliCommento(id) {
  esito(await supabase.from("bozza_commenti").delete().eq("id", id).select("id").single());
}
