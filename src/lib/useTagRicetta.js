import { useEffect, useState } from "react";
import { listGruppiTag, listTagRicetta } from "./api/categorieRicetta";

// L'elenco dei tag, chiesto solo da chi li sta scegliendo.
export function useTagRicetta(serve) {
  const [dati, setDati] = useState({ gruppi: [], tag: [] });

  useEffect(() => {
    if (!serve) return undefined;
    let vivo = true;
    Promise.resolve()
      .then(() => Promise.all([listGruppiTag(), listTagRicetta()]))
      .then(([gruppi, tag]) => vivo && setDati({ gruppi: gruppi ?? [], tag: tag ?? [] }))
      // SILENZIO MOTIVATO: senza elenco non si aggiunge, ma i tag già messi restano visibili.
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [serve]);

  return dati;
}
