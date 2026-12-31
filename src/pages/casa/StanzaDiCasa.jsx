import useStanzaDiCasa from "../../components/useStanzaDiCasa";
import { PRIVATO } from "./archivi";
import ContiDiCasa from "./ContiDiCasa";

const FRASI = {
  controllo: "Caricamento…",
  chiusa: "La stanza di casa non è aperta per questo accesso.",
  errore: "Non riesco ad aprire la stanza di casa. Riprova più tardi.",
};

// `data-riservato`: di qui non finisce niente in una segnalazione, né testo né immagine.
export default function StanzaDiCasa() {
  const stato = useStanzaDiCasa();
  if (stato !== "mia") {
    return (
      <p className="testo-sala text-b58-charcoal-soft" role={stato === "errore" ? "alert" : "status"}>
        {FRASI[stato]}
      </p>
    );
  }
  return (
    <div data-riservato="" data-senza-bozza="">
      <ContiDiCasa archivio={PRIVATO} />
    </div>
  );
}
