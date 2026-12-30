import { getResa, listCollegate, listComponenti } from "./preparazioniCollegate";
import { listRecipeIngredientsDisplay } from "./recipeIngredients";
import { listDaCollegare } from "./ricettaDaCollegare";
import { listRecipeSteps } from "./recipeSteps";

// Tutta la ricetta in una volta (30/12/2026): per sapere quanto serve di una
// preparazione dentro un'altra bisogna averle lette tutte. Senza prezzi: vale
// anche per lo staff.

async function leggiUna(id) {
  const [resa, righe, daCollegare, passi, componenti, collegate] = await Promise.all([
    getResa(id),
    listRecipeIngredientsDisplay(id),
    listDaCollegare(id),
    listRecipeSteps(id),
    listComponenti(id),
    listCollegate(id),
  ]);
  return { resa, righe, daCollegare, passi, componenti, collegate };
}

export async function leggiAlbero(radiceId) {
  const [componenti, collegate] = await Promise.all([listComponenti(radiceId), listCollegate(radiceId)]);
  const radice = { componenti, collegate };
  const nodi = new Map();
  const viste = new Set([radiceId]);
  let daLeggere = [radice];
  while (daLeggere.length > 0) {
    const ids = daLeggere
      .flatMap((d) => [...d.collegate.map((c) => c.preparazione?.id), ...d.componenti.map((r) => r.component?.id)])
      .filter((id) => id && !viste.has(id));
    const nuove = [...new Set(ids)];
    nuove.forEach((id) => viste.add(id));
    daLeggere = await Promise.all(
      nuove.map((id) =>
        leggiUna(id).catch((e) => ({ errore: e.message, resa: null, righe: [], daCollegare: [], passi: [], componenti: [], collegate: [] }))
      )
    );
    nuove.forEach((id, i) => nodi.set(id, daLeggere[i]));
  }
  return { radice, nodi };
}
