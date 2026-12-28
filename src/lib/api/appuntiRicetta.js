import { supabase } from "../supabase";

// «Cosa è cambiato» e «dubbi» (28/12/2026): solo il titolare, lo dice il database.
export async function listAppunti(recipeId) {
  const { data, error } = await supabase
    .from("recipe_appunti")
    .select("id, tipo, il, testo")
    .eq("recipe_id", recipeId)
    .order("il", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function aggiungiAppunto(recipeId, tipo, testo) {
  const { error } = await supabase.from("recipe_appunti").insert({ recipe_id: recipeId, tipo, testo });
  if (error) throw error;
}

export async function togliAppunto(id) {
  const { error } = await supabase.from("recipe_appunti").delete().eq("id", id);
  if (error) throw error;
}
