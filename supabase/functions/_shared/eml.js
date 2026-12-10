/**
 * I messaggi dentro i messaggi (10/12/2026): una PEC porta l'originale in
 * `postacert.eml`, e la fattura sta lì dentro. Qui si apre e si tirano fuori
 * i file e il testo, anche se il messaggio ne contiene un altro.
 *
 * Il contenuto lo sceglie chi manda: profondità, numero di file e peso totale
 * hanno un tetto, e quello che non si apre si DICE (`problemi`), non si tace.
 *
 * Il lettore (`postal-mime`) arriva da fuori, così si prova in
 * tests/unita/eml.test.js senza rete.
 */
import { allegatoDaTacere, eGestorePec } from "./pec.js";

export const LIMITI_EML = { profondita: 3, file: 20, byte: 20 * 1024 * 1024, testo: 5000 };

const PER_ESTENSIONE = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

export function eMessaggioAllegato(a) {
  return /^message\/rfc822\b/i.test(a?.mime ?? "") || /\.eml$/i.test(a?.file_name ?? "");
}

/**
 * Le ricevute del gestore (accettazione, consegna, e le «mancate») portano
 * dentro la NOSTRA mail: aprirla farebbe proporre come arrivata una cosa
 * che abbiamo mandato noi.
 */
export function eRicevutaDelGestore(oggetto, mittenteBusta) {
  return eGestorePec(mittenteBusta) &&
    /^\s*(ACCETTAZIONE|NON ACCETTAZIONE|PRESA IN CARICO|AVVENUTA CONSEGNA|CONSEGNA|MANCATA CONSEGNA|AVVISO DI [A-Z ]+|ERRORE)[^:]{0,40}:/i
      .test(String(oggetto ?? ""));
}

/** Lo stesso ripulito di `posta-in-arrivo`: il nome della fattura non deve cambiare. */
const nomePulito = (n) => String(n || "allegato").replace(/[^\w.-]+/g, "_").slice(-120);

/**
 * @param {Uint8Array} byte il file .eml
 * @param {{parse: Function}} PostalMime
 * @returns {Promise<{file: Array<{nome: string, mime: string, byte: Uint8Array}>, testi: string[], problemi: string[]}>}
 */
export async function apriMessaggio(byte, PostalMime, limiti = LIMITI_EML) {
  const esito = { file: [], testi: [], problemi: [] };
  let peso = 0;
  let messaggi = 0;

  async function apri(contenuto, livello) {
    if (++messaggi > limiti.file) {
      esito.problemi.push("ci sono troppi messaggi uno dentro l'altro");
      return;
    }
    let letto;
    try {
      letto = await PostalMime.parse(contenuto, { forceRfc822Attachments: true, maxNestingDepth: 30 });
    } catch {
      esito.problemi.push("il messaggio allegato non si apre");
      return;
    }
    const allegati = letto?.attachments ?? [];
    const testo = String(letto?.text || String(letto?.html ?? "").replace(/<[^>]+>/g, " ")).trim();
    if (!letto?.from && !letto?.subject && !allegati.length) {
      esito.problemi.push("il messaggio allegato non è leggibile");
      return;
    }
    if (testo) esito.testi.push(testo.slice(0, limiti.testo));

    for (const a of allegati) {
      const dati = new Uint8Array(a.content);
      const nome = nomePulito(a.filename ?? (a.mimeType === "message/rfc822" ? "messaggio.eml" : "allegato"));
      if (eMessaggioAllegato({ mime: a.mimeType, file_name: nome })) {
        if (livello >= limiti.profondita) esito.problemi.push(`${nome}: troppi messaggi uno dentro l'altro`);
        else await apri(dati, livello + 1);
        continue;
      }
      // I file della busta di una PEC annidata non contano: la busta che vale è quella di fuori.
      if (allegatoDaTacere(nome)) continue;
      if (esito.file.length >= limiti.file || peso + dati.byteLength > limiti.byte) {
        esito.problemi.push(`${nome}: non l'ho aperto, il messaggio allegato è troppo grande`);
        continue;
      }
      peso += dati.byteLength;
      const estensione = nome.split(".").pop().toLowerCase();
      const generico = !a.mimeType || a.mimeType === "application/octet-stream";
      esito.file.push({ nome, mime: generico ? PER_ESTENSIONE[estensione] ?? "application/octet-stream" : a.mimeType, byte: dati });
    }
  }

  await apri(byte, 1);
  return esito;
}
