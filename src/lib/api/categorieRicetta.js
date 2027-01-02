import { supabase } from "../supabase";

// Le categorie del Ricettario sono dati (02/01/2027, migrazione 20261231000009):
// scritture su una tabella sola, la RLS titolare-only è la barriera.

const esito = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export async function listCategorieRicetta() {
  return esito(
    await supabase.from("categorie_ricetta").select("*").order("ordine").order("nome"),
  );
}

export async function listSottocategorieRicetta() {
  return esito(
    await supabase.from("sottocategorie_ricetta").select("*").order("ordine").order("nome"),
  );
}

// Il codice nasce dal nome e non cambia più: rinominare cambia solo il nome.
// La coda casuale evita che il nome lasciato libero da una rinomina risulti
// ancora «occupato».
export const codiceDaNome = (nome) =>
  String(nome ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);

const codiceNuovo = (nome) => `${codiceDaNome(nome) || "categoria"}_${Math.random().toString(36).slice(2, 6)}`;

export async function creaCategoriaRicetta({ nome, ordine }) {
  esito(
    await supabase
      .from("categorie_ricetta")
      .insert({ codice: codiceNuovo(nome), nome: nome.trim(), ordine }),
  );
}

export async function aggiornaCategoriaRicetta(codice, dati) {
  esito(await supabase.from("categorie_ricetta").update(dati).eq("codice", codice).select("codice").single());
}

export async function eliminaCategoriaRicetta(codice) {
  esito(await supabase.from("categorie_ricetta").delete().eq("codice", codice).select("codice").single());
}

export async function creaSottocategoriaRicetta({ categoria, nome, ordine }) {
  esito(await supabase.from("sottocategorie_ricetta").insert({ categoria, nome: nome.trim(), ordine }));
}

export async function aggiornaSottocategoriaRicetta(id, dati) {
  esito(await supabase.from("sottocategorie_ricetta").update(dati).eq("id", id).select("id").single());
}

export async function eliminaSottocategoriaRicetta(id) {
  esito(await supabase.from("sottocategorie_ricetta").delete().eq("id", id).select("id").single());
}
