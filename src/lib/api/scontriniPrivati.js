// GLI SCONTRINI DELLA STANZA DI CASA (31/12/2026) — passo 3.
//
// Foto nel deposito `casa-scontrini`, righe in `casa_privata.scontrini`: niente
// di qui tocca le tabelle o il deposito dell'azienda.
// Prima la foto e la riga, poi la lettura: se la lettura fallisce lo scontrino
// resta, e importo e giorno si scrivono a mano.

import { supabase } from "../supabase";
import { giaCaricata, appuntoDaLettura } from "../calcoli/daCollocare";
import { leggiFoto } from "./assistenteFoto";

const BUCKET = "casa-scontrini";
const stanza = () => supabase.schema("casa_privata");
const scontrini = () => stanza().from("scontrini");

async function fatto(richiesta) {
  const { data, error } = await richiesta;
  if (error) throw error;
  return data;
}

const togliDalDeposito = (path) => fatto(supabase.storage.from(BUCKET).remove([path]));

// Una foto rimasta dopo la registrazione si toglie alla volta dopo.
async function pulisciFotoRimaste() {
  const rimaste = await fatto(
    scontrini().select("id, foto_path").not("confermato_il", "is", null).not("foto_path", "is", null).limit(20),
  );
  for (const r of rimaste) {
    await togliDalDeposito(r.foto_path);
    await fatto(scontrini().update({ foto_path: null }).eq("id", r.id));
  }
}

const comeSpesa = (r) => ({
  id: r.id,
  importo: r.importo,
  data: r.data,
  controparte: r.negozio,
  descrizione: r.cosa,
  incertezza: r.incertezza,
  foto_path: r.foto_path,
  creata_il: r.creato_il,
});

export async function listScontriniPrivati() {
  // SILENZIO MOTIVATO: è solo pulizia; la foto resta privata e si riprova.
  await pulisciFotoRimaste().catch(() => {});
  const righe = await fatto(scontrini().select("*").is("confermato_il", null).order("creato_il", { ascending: false }));
  return righe.map(comeSpesa);
}

export async function storiaNegoziPrivati(quante = 100) {
  const righe = await fatto(
    scontrini()
      .select("negozio, movimento:movimento_id(categoria)")
      .not("movimento_id", "is", null)
      .not("negozio", "is", null)
      .order("confermato_il", { ascending: false })
      .limit(quante),
  );
  return righe.map((r) => ({ negozio: r.negozio, categoria: r.movimento?.categoria }));
}

function blobDaBase64(base64, tipo) {
  const byte = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Blob([byte], { type: tipo });
}

async function campiLetti(pronta) {
  // «casa»: niente di quello che c'è scritto finisce nel registro dell'azienda.
  // Una funzione non ancora ripubblicata quel genere non lo sa registrare.
  const esito = await leggiFoto({ base64: pronta.base64, tipo: pronta.tipo, genere: "casa" });
  if (!esito?.acquisto) {
    return { incertezza: "Qui non ho letto una spesa: scrivi tu importo e giorno, oppure toglila." };
  }
  const a = appuntoDaLettura(esito);
  return { importo: a.importo, data: a.data, negozio: a.controparte, cosa: a.descrizione, incertezza: a.incertezza };
}

/**
 * Salva la foto e poi la fa leggere. `chiave` è una per foto e si ripassa a ogni
 * «Riprova»: non nascono né un secondo file né un secondo scontrino.
 * @returns {{avviso: ?string}} l'avviso se è salvata ma non letta
 */
export async function fotografaScontrino(pronta, chiave) {
  const path = `${chiave}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blobDaBase64(pronta.base64, pronta.tipo), { upsert: false, contentType: pronta.tipo });
  if (error && !giaCaricata(error)) throw new Error(`Non sono riuscito a conservare la foto: ${error.message}`);
  const { error: riga } = await scontrini().insert({ id: chiave, foto_path: path });
  if (riga && riga.code !== "23505") throw riga;
  try {
    await fatto(scontrini().update(await campiLetti(pronta)).eq("id", chiave).is("confermato_il", null));
  } catch (e) {
    return { avviso: `La foto è salvata ma non l'ho letta (${e.message}): scrivi tu importo e giorno.` };
  }
  return { avviso: null };
}

export async function registraScontrinoPrivato(spesa, { importo, data, categoria, carta }) {
  await fatto(
    stanza().rpc("registra_scontrino", {
      p_id: spesa.id,
      p_importo: importo,
      p_data: data,
      p_categoria: categoria,
      p_carta: carta,
    }),
  );
  // SILENZIO MOTIVATO: la spesa è scritta; la foto si toglie alla prossima apertura.
  if (spesa.foto_path) await pulisciFotoRimaste().catch(() => {});
}

// Prima la foto, poi la riga: se il secondo passo fallisce la riga resta e si ritocca.
export async function eliminaScontrinoPrivato(spesa) {
  if (spesa.foto_path) await togliDalDeposito(spesa.foto_path);
  const tolte = await fatto(scontrini().delete().eq("id", spesa.id).is("confermato_il", null).select("id"));
  // Da una pagina vecchia: intanto è diventato una spesa, e va detto.
  if (!tolte.length) throw new Error("Questo scontrino era già registrato o tolto: controlla i conti.");
}

export async function urlFotoPrivata(path) {
  const data = await fatto(supabase.storage.from(BUCKET).createSignedUrl(path, 3600));
  return data.signedUrl;
}
