import { supabase } from "../supabase";

// LE PREPARAZIONI DENTRO UNA RICETTA (27/12/2026).
//
// Due strade portano una preparazione in un piatto: l'ingrediente vero (che fa
// costo e scarico) e il collegamento «per cucinare» (che non li fa). Qui si
// leggono insieme, SENZA prezzi: le stesse letture valgono per lo staff.

const esito = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export async function listComponenti(recipeId) {
  return esito(
    await supabase
      .from("recipe_ingredients")
      .select("quantity, unit, prep_note, component:component_recipe_id(id, name)")
      .eq("recipe_id", recipeId)
      .not("component_recipe_id", "is", null)
  );
}

export async function listCollegate(recipeId) {
  return esito(
    await supabase
      .from("recipe_preparazioni_collegate")
      .select("id, uso, quantita, unita, posizione, preparazione:preparazione_id(id, name)")
      .eq("recipe_id", recipeId)
      .order("posizione")
      .order("created_at")
  );
}

export async function collegaPreparazione(recipeId, { preparazione_id, uso, quantita, unita, posizione }) {
  esito(
    await supabase
      .from("recipe_preparazioni_collegate")
      .insert({ recipe_id: recipeId, preparazione_id, uso, quantita, unita, posizione })
  );
}

export async function scollegaPreparazione(id) {
  esito(await supabase.from("recipe_preparazioni_collegate").delete().eq("id", id));
}

export async function getResa(recipeId) {
  return esito(await supabase.from("recipes").select("yield_quantity, yield_unit, resa_nota, produzione_grande, conservazione, conservazione_gradi, rigenerazione, buste").eq("id", recipeId).single());
}
