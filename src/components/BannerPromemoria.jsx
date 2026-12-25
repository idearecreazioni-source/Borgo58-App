import { useState } from "react";
import { Link } from "react-router-dom";
import { segnaDaSistemare } from "../lib/api/daSistemare";

// Il promemoria «Da sistemare» che si sta lavorando, in cima alla schermata
// di MEMO. Non si segna fatto da sé: MEMO può proporre più cose o fare una
// domanda, e quando è finita lo decide Alessio.
export default function BannerPromemoria({ promemoria, occupato = false, children }) {
  const [stato, setStato] = useState(""); // "" | "salvo" | "fatto"
  const [errore, setErrore] = useState("");

  const chiudi = async () => {
    setStato("salvo");
    setErrore("");
    try {
      await segnaDaSistemare(promemoria.id, "sistemata");
      setStato("fatto");
    } catch (e) {
      setStato("");
      setErrore(e.message);
    }
  };

  return (
    <section aria-label="Promemoria da sistemare" className="mb-4 rounded-xl border border-stone-300 p-3">
      <p className="testo-sala font-semibold text-b58-charcoal">Stai sistemando un promemoria</p>
      {children}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {stato === "fatto" ? (
          <p role="status" className="testo-sala text-b58-azione-dark-testo">
            Segnato come fatto.
          </p>
        ) : (
          <button
            type="button"
            onClick={chiudi}
            disabled={occupato || stato === "salvo"}
            className="tocco-bottone testo-sala rounded-lg border border-b58-charcoal/20 px-4 text-b58-charcoal disabled:opacity-50"
          >
            {stato === "salvo" ? "Lo sto segnando…" : "Ho finito: segna fatto"}
          </button>
        )}
        <Link to="/da-sistemare" className="tocco-inline testo-sala underline text-b58-charcoal-soft">
          Torna a «Da sistemare»
        </Link>
      </div>
      {errore && (
        <p role="alert" className="testo-sala mt-2 text-b58-terracotta-dark-testo">
          {errore}
        </p>
      )}
    </section>
  );
}
