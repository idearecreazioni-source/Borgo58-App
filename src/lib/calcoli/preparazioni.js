import { rigaOriginale, soloQuantoBasta } from "./bozzeRicetta";
import { scala } from "./moltiplicatore";

const numero = (n) => Number(n).toLocaleString("it-IT", { maximumFractionDigits: 6 });
export const quantoServe = (q, u) => (q == null ? null : [numero(q), u].filter(Boolean).join(" "));

/**
 * Una voce per preparazione, anche se compare due volte («per mantecare» e
 * «filo finale») o sia come ingrediente sia come collegamento. Gli usi scritti
 * a mano vincono sul totale dell'ingrediente: dicono di più.
 */
export function raggruppaPreparazioni(componenti = [], collegate = [], fattore = 1) {
  const voci = new Map();
  for (const c of collegate) {
    const p = c.preparazione;
    if (!p) continue;
    const voce = voci.get(p.id) ?? { id: p.id, nome: p.name, usi: [] };
    const testo = [quantoServe(scala(c.quantita, fattore), c.unita), c.uso].filter(Boolean).join(" ");
    if (testo) voce.usi.push(testo);
    voci.set(p.id, voce);
  }
  for (const r of componenti) {
    const p = r.component;
    if (!p) continue;
    const voce = voci.get(p.id) ?? { id: p.id, nome: p.name, usi: [] };
    // Se gli usi scritti a mano non dicono niente, resta la dose vera.
    const dose = quantoServe(scala(r.quantity, fattore), r.unit);
    if (voce.usi.length === 0 && dose) voce.usi.push(dose);
    if (r.prep_note) voce.nota = r.prep_note;
    voci.set(p.id, voce);
  }
  return [...voci.values()];
}

/** Gli ingredienti di una preparazione come si leggono in cucina. */
export function ingredientiDiCucina(collegati = [], daCollegare = [], fattore = 1) {
  return [
    ...collegati
      .filter((r) => !r.is_preparation)
      .map((r) => ({
        chiave: r.recipe_ingredient_id,
        nome: r.ingredient_name,
        quanto: r.quanto_basta ? "q.b." : quantoServe(scala(r.quantity, fattore), r.unit),
        nota: r.prep_note,
      })),
    ...daCollegare.map((r) => ({
      chiave: `dc-${r.id}`,
      nome: r.nome,
      quanto: r.quanto_basta
        ? "q.b."
        : (quantoServe(scala(r.quantita, fattore), r.unita) ?? (soloQuantoBasta(r) ? "q.b." : "da completare")),
      nota: [r.nota, rigaOriginale(r)].filter(Boolean).join(" · ") || null,
    })),
  ];
}
