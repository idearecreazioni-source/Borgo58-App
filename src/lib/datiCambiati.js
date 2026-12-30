// Un Sì a MEMO scrive dal pannello della chat: la schermata sotto non lo sa e va riletta.
export const EVENTO_DATI_CAMBIATI = "b58:dati-cambiati";

export const avvisaDatiCambiati = () => globalThis.window?.dispatchEvent(new Event(EVENTO_DATI_CAMBIATI));
