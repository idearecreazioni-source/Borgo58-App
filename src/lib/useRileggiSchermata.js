import { useCallback, useEffect, useRef, useState } from "react";
import { EVENTO_DATI_CAMBIATI } from "./datiCambiati";
import { registrazioneInCorso } from "./registrazioneInCorso";
import { percorsoComande } from "./schermo";

// Schermate dove il lavoro in corso è fatto di tocchi o di voce: lì non si rimonta mai da soli.
const daNonToccare = (percorso) =>
  percorsoComande(percorso) ||
  percorso === "/detta" ||
  registrazioneInCorso() ||
  Boolean(document.querySelector('#contenuto [role="dialog"], #contenuto [aria-modal="true"]'));

// Quando MEMO cambia i dati, la schermata si rilegge da sola. Se però ci si è già scritto dentro, rimontarla
// butterebbe via il testo: allora si avvisa e decide chi sta lavorando.
export function useRileggiSchermata(percorso) {
  const [versione, setVersione] = useState(0);
  const [daAggiornare, setDaAggiornare] = useState(false);
  const digitato = useRef(false);

  useEffect(() => {
    digitato.current = false;
    setDaAggiornare(false);
  }, [percorso]);

  const aggiorna = useCallback(() => {
    digitato.current = false;
    setDaAggiornare(false);
    setVersione((v) => v + 1);
  }, []);

  useEffect(() => {
    const cambiati = () => (digitato.current || daNonToccare(percorso) ? setDaAggiornare(true) : aggiorna());
    window.addEventListener(EVENTO_DATI_CAMBIATI, cambiati);
    return () => window.removeEventListener(EVENTO_DATI_CAMBIATI, cambiati);
  }, [aggiorna, percorso]);

  const segnaDigitato = useCallback((e) => {
    // Il riquadro «Segnala» sta dentro la pagina ma non è della pagina.
    if (!e?.target?.closest?.("[data-fuori-dalla-foto]")) digitato.current = true;
  }, []);

  return { versione, daAggiornare, aggiorna, segnaDigitato };
}
