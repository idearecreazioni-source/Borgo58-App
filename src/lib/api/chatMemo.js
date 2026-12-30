import { supabase } from "../supabase";
import { avvisaDatiCambiati } from "../datiCambiati";

function erroreDellaChat(corpo, ripiego) {
  const errore = new Error(corpo?.errore?.messaggio ?? ripiego);
  errore.codice = corpo?.errore?.codice ?? "rete";
  errore.esito = corpo?.esito ?? null;
  errore.conversazioneId = corpo?.conversazione_id ?? null;
  return errore;
}

// Una sola porta verso memo-chat: qui resta il contratto HTTP, cosi' il
// pannello non deve indovinare se il freno sia nel corpo o nello status.
export async function mandaMessaggioAMemo({ testo, conversazioneId = null, contesto }) {
  const body = {
    testo: String(testo ?? "").trim(),
    ...(conversazioneId ? { conversazione_id: conversazioneId } : {}),
    aperta_da_percorso: contesto?.aperta_da_percorso ?? null,
    aperta_da_modulo: contesto?.aperta_da_modulo ?? null,
  };
  const { data, error } = await supabase.functions.invoke("memo-chat", { body });

  if (error) {
    let corpo = null;
    try {
      corpo = await error.context?.json?.();
    } catch {
      corpo = null;
    }
    if (corpo?.esito === "tetto") return corpo;
    throw erroreDellaChat(corpo, "Non riesco a parlare con MEMO in questo momento. Riprova tra poco.");
  }

  if (data?.esito === "tetto") return data;
  if (!data?.risposta || !data?.conversazione_id) {
    throw erroreDellaChat(data, "MEMO ha risposto in una forma che non riesco a leggere. Riprova tra poco.");
  }
  return data;
}

// Il «Sì» o il «No» su una modifica proposta. Parte solo il numero: cosa fare lo sa il server.
export async function decidiPropostaMemo(id, si) {
  const { data, error } = await supabase.functions.invoke("memo-chat", { body: { decisione: { id, si } } });
  if (error || !data?.decisione?.frase) {
    throw new Error("Non so se è arrivato. Ripremi: non si esegue due volte.");
  }
  if (data.decisione.stato === "riprova") {
    throw new Error(data.decisione.frase);
  }
  // Anche una modifica non riuscita può aver scritto in parte.
  if (["eseguita", "non_riuscita"].includes(data.decisione.stato)) avvisaDatiCambiati();
  return data.decisione;
}
