import { useCallback, useEffect, useState } from "react";
import { storiaNegozi } from "../../lib/api/contiDiCasa";

/**
 * Le categorie usate negozio per negozio, per proporre quella giusta.
 * `storia` è null finché non è arrivata: nel frattempo non si propone niente,
 * o il bottone acceso cambierebbe sotto il dito.
 */
export default function useStoriaNegozi(attiva = true, leggi = storiaNegozi) {
  const [storia, setStoria] = useState(null);
  useEffect(() => {
    if (!attiva) return;
    // SILENZIO MOTIVATO: è solo un suggerimento; senza, si propone dalle parole
    // dello scontrino o si sceglie a mano.
    leggi()
      .then(setStoria)
      .catch(() => setStoria([]));
  }, [attiva, leggi]);
  const ricorda = useCallback((negozio, categoria) => setStoria((s) => [{ negozio, categoria }, ...(s ?? [])]), []);
  return [storia, ricorda];
}
