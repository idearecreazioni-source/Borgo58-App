// I CONTI DI CASA (26/12/2026) — le regole della schermata «Conti», senza database.
//
// Casa serve all'economia domestica. Dal libretto si preleva soltanto (niente
// pagamenti elettronici) e ci entra la pensione: quindi si spende in contanti,
// si preleva, arriva la pensione. Dal 29/12/2026 ci sono anche le spese di casa
// pagate con la carta di un conto corrente personale: di quel conto il saldo non
// si tiene, si segnano solo i soldi usati per casa (entrano e subito escono, e
// contanti e libretto non si muovono). I dati sono gli stessi della prima nota: qui c'è solo
// il modo di leggerli per una casa invece che per un ristorante.

export const CATEGORIE_USCITA = ["Spesa", "Casa e bollette", "Auto", "Salute", "Svago", "Tasse", "Altro"];
export const SALDO_INIZIALE = "Saldo iniziale";
export const PENSIONE = "Pensione";
export const CATEGORIE_ENTRATA = [PENSIONE, "Altra entrata", SALDO_INIZIALE];

// Uno spostamento sono DUE righe (esce di qua, entra di là): non è né una
// spesa né un'entrata. Il versamento usa le causali che il database ha già.
export const VERSAMENTO = { uscita: "Versamento in banca", entrata: "Versamento dalla cassa" };
export const PRELIEVO = { uscita: "Prelievo dal libretto", entrata: "Prelievo in contanti" };
const SPOSTAMENTI = [VERSAMENTO, PRELIEVO];

export const ENTRATA_DA_CC = "Dal conto corrente";

// Il legame sta in `riferimento_pagamento`: «cc:<id della spesa>» sulle due righe
// di una spesa pagata con la carta, «rata:<id>» sulla spesa nata da una rata.
const pezzo = (m, prefisso) =>
  String(m?.riferimento_pagamento ?? "")
    .split("|")
    .find((p) => p.startsWith(prefisso)) ?? null;

export const chiaveCartaDi = (m) => pezzo(m, "cc:");
export const rataDi = (m) => pezzo(m, "rata:")?.slice(5) ?? null;
export const riferimentoDi = ({ carta, rata }) =>
  [carta && `cc:${carta}`, rata && `rata:${rata}`].filter(Boolean).join("|") || null;

const causaleDi = (m) => m?.causale?.label ?? "";
const centesimi = (n) => Math.round(Number(n) * 100);

export const eSpostamento = (m) => SPOSTAMENTI.some((s) => s[m.direction] === causaleDi(m));

/** «12,50», «1.234,50» o «12.50» → numero; null se non è un importo valido. */
export function leggiImporto(testo) {
  let t = String(testo ?? "").replace(/[\s€]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

/** L'importo dell'ultima pensione, come lo si scriverebbe; "" la prima volta. */
export function ultimaPensione(movimenti) {
  // L'elenco arriva dal più recente.
  const m = movimenti.find((x) => x.direction === "entrata" && causaleDi(x) === PENSIONE);
  return m ? String(m.amount).replace(".", ",") : "";
}

/** Quanto c'è in contanti e sul libretto. Le righe con data futura non contano ancora. */
export function saldi(movimenti, oggi) {
  let contanti = 0;
  let libretto = 0;
  for (const m of movimenti) {
    if (m.movement_date > oggi) continue;
    const valore = (m.direction === "entrata" ? 1 : -1) * centesimi(m.amount);
    if (m.mezzo === "banca") libretto += valore;
    else contanti += valore;
  }
  return { contanti: contanti / 100, libretto: libretto / 100, totale: (contanti + libretto) / 100 };
}

/** Il mese di `oggi`: entrate, uscite, quanto resta e dove sono andati i soldi. */
export function riepilogoMese(movimenti, oggi) {
  const mese = oggi.slice(0, 7);
  let entrate = 0;
  let uscite = 0;
  const perCategoria = new Map();
  for (const m of movimenti) {
    if (!m.movement_date.startsWith(mese) || m.movement_date > oggi) continue;
    if (eSpostamento(m) || causaleDi(m) === SALDO_INIZIALE) continue;
    if (m.direction === "entrata") {
      entrate += centesimi(m.amount);
    } else {
      uscite += centesimi(m.amount);
      const nome = causaleDi(m) || "Senza categoria";
      perCategoria.set(nome, (perCategoria.get(nome) ?? 0) + centesimi(m.amount));
    }
  }
  return {
    entrate: entrate / 100,
    uscite: uscite / 100,
    resta: (entrate - uscite) / 100,
    categorie: [...perCategoria.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([nome, c]) => ({ nome, totale: c / 100 })),
  };
}

/** L'altra metà di uno spostamento: stesso istante di scrittura, stesso importo, verso opposto. */
export function altraMeta(movimento, movimenti) {
  const carta = chiaveCartaDi(movimento);
  if (carta) {
    return movimenti.find((m) => m.direction !== movimento.direction && chiaveCartaDi(m) === carta) ?? null;
  }
  const coppia = SPOSTAMENTI.find((s) => s[movimento.direction] === causaleDi(movimento));
  if (!coppia) return null;
  const opposto = movimento.direction === "uscita" ? "entrata" : "uscita";
  return (
    movimenti.find(
      (m) =>
        m.id !== movimento.id &&
        m.direction === opposto &&
        causaleDi(m) === coppia[opposto] &&
        m.created_at === movimento.created_at &&
        centesimi(m.amount) === centesimi(movimento.amount),
    ) ?? null
  );
}

/** L'elenco da mostrare: uno spostamento è una riga sola, non due. */
export function righeDaMostrare(movimenti) {
  const nascoste = new Set();
  const righe = [];
  for (const m of movimenti) {
    if (nascoste.has(m.id)) continue;
    const altra = altraMeta(m, movimenti);
    const carta = Boolean(altra && chiaveCartaDi(m));
    // Con la carta la riga da mostrare è la spesa, non i soldi che l'hanno coperta.
    if (carta && m.direction === "entrata") continue;
    if (altra) nascoste.add(altra.id);
    const spostamento = eSpostamento(m);
    const versamento = causaleDi(m) === VERSAMENTO[m.direction];
    righe.push({
      movimento: m,
      ids: altra ? [m.id, altra.id] : [m.id],
      spostamento,
      carta,
      // Il versamento del database scrive la nota in `note`, con una frase sua se non se ne dà una.
      nota: m.business_purpose || (m.note && ![VERSAMENTO.uscita, VERSAMENTO.entrata].includes(m.note) ? m.note : ""),
      titolo: spostamento ? (versamento ? "Contanti → libretto" : "Libretto → contanti") : causaleDi(m) || "Senza categoria",
    });
  }
  return righe;
}
