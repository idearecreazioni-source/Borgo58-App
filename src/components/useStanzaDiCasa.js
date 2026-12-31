import { useEffect, useState } from "react";
import { laStanzaEMia } from "../lib/api/contiPrivati";

/** "controllo" finché non si sa, poi "mia", "chiusa" o "errore". */
export default function useStanzaDiCasa(attiva = true) {
  const [stato, setStato] = useState("controllo");
  useEffect(() => {
    if (!attiva) return;
    // SILENZIO MOTIVATO: se non si riesce a chiedere, la voce di menu non compare;
    // la pagina della stanza lo dice a chi la apre.
    laStanzaEMia()
      .then((mia) => setStato(mia ? "mia" : "chiusa"))
      .catch(() => setStato("errore"));
  }, [attiva]);
  return stato;
}
