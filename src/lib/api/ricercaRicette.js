import { supabase } from "../supabase";

// Le righe di TUTTE le ricette, per cercare per ingrediente. A pagine: una
// lettura si ferma a mille righe, e una ricerca a metà sembrerebbe «non c'è».
async function tutte(tabella, colonne, ordine = "id") {
  const righe = [];
  for (let da = 0; ; da += 1000) {
    const { data, error } = await supabase.from(tabella).select(colonne).order(ordine).range(da, da + 999);
    if (error) throw error;
    righe.push(...(data ?? []));
    if ((data ?? []).length < 1000) return righe;
  }
}

// Quasi tutti gli ingredienti stanno ancora «da collegare»: si guardano tutte
// e due le tabelle.
export async function righePerCercare() {
  // ⚠️ I nomi vengono dalla vista: i prodotti del magazzino la sala non li
  // legge, e una lettura diretta tornerebbe vuota senza dire niente.
  const [collegate, nomi, daCollegare] = await Promise.all([
    tutte("recipe_ingredients", "recipe_id, component_recipe_id"),
    tutte("recipe_ingredients_display", "recipe_id, ingredient_name", "recipe_ingredient_id"),
    tutte("ricetta_ingredienti_da_collegare", "recipe_id, nome"),
  ]);
  return { collegate, nomi, daCollegare };
}
