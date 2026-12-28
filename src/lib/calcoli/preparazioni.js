import { rigaOriginale, soloQuantoBasta } from "./bozzeRicetta";
import { scala } from "./moltiplicatore";

const numero = (n) => Number(n).toLocaleString("it-IT", { maximumFractionDigits: 6 });
export const quantoServe = (q, u) => (q == null ? null : [numero(q), u].filter(Boolean).join(" "));

// Solo pesi fra loro e volumi fra loro: un grammo non diventa un millilitro.
const PESI = { g: 1, kg: 1000 };
const VOLUMI = { ml: 1, cl: 10, l: 1000 };
function converti(quantita, da, a) {
  if (da === a) return quantita;
  for (const scala of [PESI, VOLUMI]) if (scala[da] && scala[a]) return (quantita * scala[da]) / scala[a];
  return null;
}

/**
 * Quante volte la ricetta intera di una preparazione serve per le dosi usate
 * (27/12/2026, Alessio: «in base a ciò che mi serve davvero»). `null` se non
 * si può sapere: manca la resa, manca anche una sola dose, o le unità non
 * sono confrontabili. Non si indovina.
 */
export function fattoreDaQuelloCheServe(dosi = [], resa) {
  const intera = Number(resa?.yield_quantity);
  if (!(intera > 0) || dosi.length === 0) return null;
  let serve = 0;
  for (const d of dosi) {
    const q = Number(d.quantita) > 0 ? converti(Number(d.quantita), d.unita, resa.yield_unit) : null;
    if (q == null) return null;
    serve += q;
  }
  return serve / intera;
}

/**
 * Una voce per preparazione, anche se compare due volte («per mantecare» e
 * «filo finale») o sia come ingrediente sia come collegamento. Gli usi scritti
 * a mano vincono sul totale dell'ingrediente: dicono di più.
 */
export function raggruppaPreparazioni(componenti = [], collegate = [], fattore = 1) {
  const voci = new Map();
  // Se è un ingrediente vero, la sua quantità è il totale; gli usi a mano la
  // dividono soltanto, e non si sommano sopra.
  const vere = new Map();
  for (const r of componenti) {
    if (!r.component) continue;
    vere.set(r.component.id, [...(vere.get(r.component.id) ?? []), { quantita: scala(r.quantity, fattore), unita: r.unit }]);
  }
  for (const c of collegate) {
    const p = c.preparazione;
    if (!p) continue;
    const voce = voci.get(p.id) ?? { id: p.id, nome: p.name, usi: [] };
    voce.dosi = [...(voce.dosi ?? []), { quantita: scala(c.quantita, fattore), unita: c.unita }];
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
  for (const [id, dosi] of vere) {
    const voce = voci.get(id);
    // Usi scritti a mano che non tornano col totale vero: si dice il totale,
    // perché è su quello che si fanno i conti.
    const unita = dosi[0].unita;
    const somma = (elenco) =>
      elenco.reduce((t, d) => {
        const q = d.quantita > 0 ? converti(Number(d.quantita), d.unita, unita) : null;
        return t == null || q == null ? null : t + q;
      }, 0);
    const aMano = somma((voce.dosi ?? []).filter((d) => d.quantita != null));
    const vero = somma(dosi);
    if (aMano > 0 && vero > 0 && Math.abs(aMano - vero) > vero * 0.005) {
      voce.usi.push(`in tutto ${quantoServe(Number(vero.toPrecision(4)), unita)}`);
    }
    voce.dosi = dosi;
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
        segni: r,
      })),
    ...daCollegare.map((r) => ({
      chiave: `dc-${r.id}`,
      nome: r.nome,
      quanto: r.quanto_basta
        ? "q.b."
        : (quantoServe(scala(r.quantita, fattore), r.unita) ?? (soloQuantoBasta(r) ? "q.b." : "da completare")),
      nota: [r.nota, rigaOriginale(r)].filter(Boolean).join(" · ") || null,
      segni: r,
    })),
  ];
}
