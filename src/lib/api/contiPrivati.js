// I CONTI PRIVATI DI CASA DENTRO WORK (31/12/2026) — passo 2.
//
// Stanno nello schema `casa_privata`, che l'azienda non legge e che si apre al
// solo proprietario. Le righe escono di qui nella forma della prima nota, così
// le regole di `calcoli/contiDiCasa` e la schermata di casa restano le stesse.
// Niente di qui deve toccare le tabelle dell'azienda.

import { supabase } from "../supabase";
import { leggiAPagine } from "../calcoli/investimento";
import { ENTRATA_DA_CC, PRELIEVO, VERSAMENTO, riferimentoDi } from "../calcoli/contiDiCasa";

const stanza = () => supabase.schema("casa_privata");
const movimenti = () => stanza().from("movimenti");
const rate = () => stanza().from("rate");

async function fatto(richiesta) {
  const { data, error } = await richiesta;
  if (error) throw error;
  return data;
}

/** La stanza è di questo accesso? La riga del proprietario la vede solo lui. */
export async function laStanzaEMia() {
  const righe = await fatto(stanza().from("proprietario").select("user_id").limit(1));
  return righe.length > 0;
}

const comeInPrimaNota = (r) => ({
  id: r.id,
  direction: r.direzione,
  amount: r.importo,
  movement_date: r.data,
  created_at: r.creato_il,
  mezzo: r.mezzo,
  causale: { label: r.categoria },
  business_purpose: r.nota,
  riferimento_pagamento: r.riferimento,
});

export async function listMovimentiPrivati() {
  const righe = await leggiAPagine(async (da, a) =>
    fatto(
      movimenti()
        .select("*")
        .order("data", { ascending: false })
        .order("creato_il", { ascending: false })
        .order("id")
        .range(da, a),
    ),
  );
  return righe.map(comeInPrimaNota);
}

const riga = ({ direction, importo, data, categoria, mezzo, nota, riferimento }) => ({
  id: crypto.randomUUID(),
  direzione: direction,
  importo,
  data,
  categoria,
  mezzo,
  nota: nota || null,
  riferimento: riferimento ?? null,
});

// Più righe in un inserimento solo: o entrano tutte o nessuna.
const inserisci = (righe) => fatto(movimenti().insert(righe));

/** Restituisce l'id della spesa scritta: serve a chiudere la rata che l'ha generata. */
export async function registraPrivato({ rata, ...campi }) {
  const nuova = riga({ ...campi, riferimento: riferimentoDi({ rata }) });
  await inserisci([nuova]);
  return nuova.id;
}

export async function registraPrivatoConCarta({ rata, categoria, ...campi }) {
  const id = crypto.randomUUID();
  const comune = { ...campi, mezzo: "cassa" };
  await inserisci([
    { ...riga({ ...comune, direction: "uscita", categoria, riferimento: riferimentoDi({ carta: id, rata }) }), id },
    riga({ ...comune, direction: "entrata", categoria: ENTRATA_DA_CC, riferimento: riferimentoDi({ carta: id }) }),
  ]);
  return id;
}

export async function spostaPrivato({ versoIlLibretto, importo, data, nota }) {
  const nomi = versoIlLibretto ? VERSAMENTO : PRELIEVO;
  const comune = { importo, data, nota };
  await inserisci([
    riga({ ...comune, direction: "uscita", categoria: nomi.uscita, mezzo: versoIlLibretto ? "cassa" : "banca" }),
    riga({ ...comune, direction: "entrata", categoria: nomi.entrata, mezzo: versoIlLibretto ? "banca" : "cassa" }),
  ]);
}

export async function correggiPrivato(movimento, { importo, data, categoria, mezzo, nota }, gemella = null) {
  // Le due righe della carta restano uguali, o i contanti si sposterebbero da soli.
  if (gemella) {
    await fatto(movimenti().update({ importo, data, nota: nota || null }).in("id", [movimento.id, gemella]));
  }
  await fatto(movimenti().update({ importo, data, categoria, mezzo, nota: nota || null }).eq("id", movimento.id));
}

// Cancellando la spesa di una rata, il database la rimette da pagare da sé.
export async function cancellaPrivati(ids) {
  await fatto(movimenti().delete().in("id", ids));
}

export async function listRatePrivate() {
  return fatto(
    rate().select("id, descrizione, importo, scade_il").is("movimento_id", null).order("scade_il").order("id"),
  );
}

export async function creaRatePrivate(nuove) {
  await fatto(
    rate().insert(nuove.map((r) => ({ descrizione: r.descrizione, importo: r.importo, scade_il: r.scadeIl }))),
  );
}

export async function correggiRataPrivata(id, { importo, scadeIl }) {
  await fatto(rate().update({ importo, scade_il: scadeIl }).eq("id", id));
}

export async function cancellaRataPrivata(id) {
  await fatto(rate().delete().eq("id", id));
}

export async function pagataRataPrivata(id, movimentoId) {
  // Solo se è ancora da pagare: da due apparecchi insieme si pagherebbe due volte.
  const righe = await fatto(rate().update({ movimento_id: movimentoId }).eq("id", id).is("movimento_id", null).select("id"));
  if (!righe.length) {
    throw Object.assign(new Error("La rata era già pagata o cancellata: controlla i conti e togli la spesa doppia."), {
      giaChiusa: true,
    });
  }
}
