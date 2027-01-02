import { useEffect, useMemo, useState } from "react";
import { listCategorieRicetta, listSottocategorieRicetta } from "./api/categorieRicetta";
import { CATEGORIE_DI_PARTENZA, voceCategoria } from "./calcoli/categorieRicetta";

// ⚠️ Se la lettura non torna si resta sulle categorie di partenza: le
//    schermate continuano a funzionare, e una categoria nuova si vede col suo
//    codice invece di sparire.
export function useCategorieRicetta() {
  const [categorie, setCategorie] = useState(CATEGORIE_DI_PARTENZA);
  const [sottocategorie, setSottocategorie] = useState([]);
  const [pronte, setPronte] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.resolve()
      .then(() => Promise.all([listCategorieRicetta(), listSottocategorieRicetta()]))
      .then(([c, s]) => {
        if (!vivo) return;
        if (c?.length) setCategorie(c.map(voceCategoria));
        setSottocategorie(s ?? []);
      })
      // SILENZIO MOTIVATO: restano le categorie di partenza, e una nuova si vede col suo codice.
      .catch(() => {})
      .finally(() => vivo && setPronte(true));
    return () => {
      vivo = false;
    };
  }, []);

  return useMemo(() => ({ categorie, sottocategorie, pronte }), [categorie, sottocategorie, pronte]);
}
