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
      nota: r.nota || null,
      originale: rigaOriginale(r),
      incompleta: !r.quanto_basta && (r.quantita == null || !r.unita),
      segni: r,
    })),
  ];
}

// ---- LA SCHEDA A LINGUETTE (30/12/2026) ----------------------------------

const figlie = (dati) => [
  ...new Set(
    [...(dati?.collegate ?? []).map((c) => c.preparazione?.id), ...(dati?.componenti ?? []).map((r) => r.component?.id)].filter(
      Boolean
    )
  ),
];

/**
 * Tutte le preparazioni di una ricetta, a ogni profondità, nell'ordine di
 * lavoro: prima quelle che servono alle altre. Ognuna una volta sola, con la
 * quantità che serve sommando TUTTI i posti dove si usa. Se non si può sapere
 * (vedi `fattoreDaQuelloCheServe`) vale il moltiplicatore di chi la usa.
 *
 * `nodi`: Map id → { resa, componenti, collegate, ... }. `staccati`: id →
 * quantità scelta a parte («Fanne una quantità diversa»).
 */
export function alberoPreparazioni({ radiceId, radice, nodi, fattore = 1, staccati = {} }) {
  const ordine = [];
  const viste = new Set([radiceId]);
  const visita = (dati) => {
    for (const id of figlie(dati)) {
      if (viste.has(id) || !nodi.has(id)) continue;
      viste.add(id);
      visita(nodi.get(id));
      ordine.push(id);
    }
  };
  visita(radice);

  const calcolate = new Map([[radiceId, { dati: radice, fattore }]]);
  const esito = new Map();
  // Al contrario dell'ordine di lavoro: chi usa viene sempre prima di chi è usato.
  for (const id of [...ordine].reverse()) {
    const dati = nodi.get(id);
    const usi = [];
    for (const [idSopra, sopra] of calcolate) {
      const voce = raggruppaPreparazioni(sopra.dati.componenti, sopra.dati.collegate, sopra.fattore).find((v) => v.id === id);
      if (voce) usi.push({ idSopra, fattore: sopra.fattore, voce });
    }
    const perQui = fattoreDaQuelloCheServe(
      usi.flatMap((u) => u.voce.dosi ?? []),
      dati.resa
    );
    const staccato = staccati[id] ?? null;
    const f = staccato ?? perQui ?? usi[0]?.fattore ?? fattore;
    calcolate.set(id, { dati, fattore: f });
    esito.set(id, {
      id,
      nome: usi[0]?.voce.nome ?? "",
      servePer: usi.map((u) => u.idSopra),
      fattore: f,
      perQui,
      staccato,
      dati,
    });
  }
  return ordine.map((id) => esito.get(id));
}

/**
 * Le preparazioni come righe fra gli ingredienti: una per uso («per
 * mantecare», «filo finale»), e la dose segue il moltiplicatore.
 */
export function righeDiPreparazione(componenti = [], collegate = [], fattore = 1) {
  const dose = (q, u) => quantoServe(scala(q, fattore), u);
  return raggruppaPreparazioni(componenti, collegate, fattore).flatMap((voce) => {
    const usi = collegate.filter((c) => c.preparazione?.id === voce.id);
    const vera = componenti.find((r) => r.component?.id === voce.id);
    const riga = (chiave, quanto, uso) => ({ chiave: `${voce.id}-${chiave}`, id: voce.id, nome: voce.nome, quanto, uso });
    let righe;
    if (usi.length > 0 && (usi.every((u) => u.quantita != null) || !vera)) {
      righe = usi.map((u, i) => riga(i, dose(u.quantita, u.unita), u.uso ?? null));
    } else {
      const aMano = usi.map((u) => [dose(u.quantita, u.unita), u.uso].filter(Boolean).join(" ")).filter(Boolean);
      righe = [riga("vera", dose(vera?.quantity, vera?.unit), aMano.join(", ") || null)];
    }
    // Il totale vero si dice quando le righe per uso non lo danno: non tornano,
    // oppure sono in un'unità che non si confronta.
    const inUsi = usi.length > 0 && usi.every((u) => u.quantita != null);
    const nonConfrontabili = vera && inUsi && usi.some((u) => converti(1, u.unita, vera.unit) == null);
    const totale =
      voce.usi.find((t) => t.startsWith("in tutto ")) ??
      (nonConfrontabili && dose(vera.quantity, vera.unit) ? `in tutto ${dose(vera.quantity, vera.unit)}` : null);
    righe[0].nota = [vera?.prep_note, totale].filter(Boolean).join(" · ") || null;
    return righe;
  });
}
