import { supabase } from "../supabase";
import { eseguiOperazione } from "../operazioni";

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

export async function creaCategoriaRicetta({ nome, ordine, per = "piatti" }) {
  esito(
    await supabase
      .from("categorie_ricetta")
      .insert({ codice: codiceNuovo(nome), nome: nome.trim(), ordine, per }),
  );
}

export async function aggiornaCategoriaRicetta(codice, dati) {
  esito(await supabase.from("categorie_ricetta").update(dati).eq("codice", codice).select("codice").single());
}

export async function eliminaCategoriaRicetta(codice) {
  esito(await supabase.from("categorie_ricetta").delete().eq("codice", codice).select("codice").single());
}

export async function creaSottocategoriaRicetta({ categoria, nome, ordine, madre = null }) {
  esito(await supabase.from("sottocategorie_ricetta").insert({ categoria, nome: nome.trim(), ordine, madre }));
}

export async function aggiornaSottocategoriaRicetta(id, dati) {
  esito(await supabase.from("sottocategorie_ricetta").update(dati).eq("id", id).select("id").single());
}

export async function eliminaSottocategoriaRicetta(id) {
  esito(await supabase.from("sottocategorie_ricetta").delete().eq("id", id).select("id").single());
}

export async function listGruppiTag() {
  return esito(await supabase.from("gruppi_tag_ricetta").select("*").order("ordine").order("nome"));
}
export async function listTagRicetta() {
  return esito(await supabase.from("tag_ricetta").select("*").order("ordine").order("nome"));
}
export async function creaGruppoTag({ nome, ordine }) {
  esito(await supabase.from("gruppi_tag_ricetta").insert({ nome: nome.trim(), ordine }));
}
export async function aggiornaGruppoTag(id, dati) {
  esito(await supabase.from("gruppi_tag_ricetta").update(dati).eq("id", id).select("id").single());
}
export async function eliminaGruppoTag(id) {
  esito(await supabase.from("gruppi_tag_ricetta").delete().eq("id", id).select("id").single());
}
export async function creaTagRicetta({ nome, gruppo_id, ordine }) {
  esito(await supabase.from("tag_ricetta").insert({ nome, gruppo_id, ordine }));
}
export async function aggiornaTagRicetta(id, dati) {
  esito(await supabase.from("tag_ricetta").update(dati).eq("id", id).select("id").single());
}
export async function eliminaTagRicetta(id) {
  esito(await supabase.from("tag_ricetta").delete().eq("id", id).select("id").single());
}

// Unire due voci doppie: lo fa il database, tutto insieme.
export async function unisciCategorie(da, verso) {
  await eseguiOperazione("unisci_categorie_ricetta", { p_da: da, p_in: verso });
}
export async function unisciSottocategorie(da, verso) {
  await eseguiOperazione("unisci_sottocategorie_ricetta", { p_da: da, p_in: verso });
}
export async function unisciTag(da, verso) {
  await eseguiOperazione("unisci_tag_ricetta", { p_da: da, p_in: verso });
}
