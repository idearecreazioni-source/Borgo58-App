import { useEffect, useRef, useState } from "react";
import { avvisaDatiCambiati } from "../lib/datiCambiati";
import { annotaDaSistemare } from "../lib/api/daSistemare";

// «Mettilo in Da sistemare»: MEMO propone, scrive solo il «Sì» di Alessio, con la stessa funzione della pagina.
// La chiave è una sola per scheda: un doppio tocco o un «Riprova» non scrivono due righe.

// La pagina «Da sistemare» e il contatore in Dashboard, se aperti, si rileggono.
export const EVENTO_DA_SISTEMARE = "b58:da-sistemare-cambiato";

const bottone =
  "tocco-bottone rounded-lg border border-b58-charcoal/15 px-3 testo-sala text-b58-charcoal hover:bg-b58-cream-dark disabled:opacity-50";
const bottonePrimario =
  "tocco-bottone rounded-lg bg-b58-azione px-4 testo-sala font-medium text-white hover:opacity-90 disabled:opacity-50";

export default function SchedaDaSistemare({ proposta }) {
  const [stato, setStato] = useState("scelta"); // scelta | scritto | scartato | chiuso
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const chiave = useRef(null);
  const bloccoSincrono = useRef(false);
  const esitoRef = useRef(null);

  useEffect(() => {
    if (stato !== "scelta") esitoRef.current?.focus();
  }, [stato]);

  const conferma = async () => {
    if (bloccoSincrono.current) return;
    bloccoSincrono.current = true;
    setLavoro(true);
    setErrore("");
    try {
      chiave.current ??= crypto.randomUUID();
      await annotaDaSistemare({ chiave: chiave.current, testo: proposta.testo });
      setStato("scritto");
      window.dispatchEvent(new Event(EVENTO_DA_SISTEMARE));
      avvisaDatiCambiati();
    } catch (e) {
      // Era già entrato e poi è stato chiuso dalla pagina: riprovare non serve.
      if (/poi chiuso/.test(e?.message ?? "")) return setStato("chiuso");
      bloccoSincrono.current = false;
      setErrore("Non sono riuscito a confermare il salvataggio. Riprova: non si scrive due volte.");
    } finally {
      setLavoro(false);
    }
  };

  const scarta = () => {
    if (bloccoSincrono.current) return;
    bloccoSincrono.current = true;
    setStato("scartato");
  };

  return (
    <section aria-label="Riga per Da sistemare proposta da MEMO" className="mt-3 rounded-xl border border-b58-charcoal/15 bg-b58-parchment p-3 space-y-2">
      <p className="testo-sala font-medium text-b58-charcoal">Da mettere in «Da sistemare»</p>
      <p className="testo-sala text-b58-charcoal-soft">Proposto da MEMO: se non l'hai chiesto tu, premi No.</p>
      <p className="testo-sala text-b58-charcoal break-words">{proposta.testo}</p>
      {stato === "scelta" && (
        <div className="flex gap-2">
          <button type="button" className={bottonePrimario} disabled={lavoro} onClick={conferma}>
            Sì, mettilo
          </button>
          <button type="button" className={bottone} disabled={lavoro} onClick={scarta}>
            No
          </button>
        </div>
      )}
      <p ref={esitoRef} tabIndex={-1} role="status" className="testo-sala text-b58-charcoal outline-none">
        {stato === "scritto" ? "Messo in «Da sistemare»." : stato === "scartato" ? "Non scritto: scheda scartata." : stato === "chiuso" ? "Era già stato salvato e poi chiuso: lo trovi in «Da sistemare»." : ""}
      </p>
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
    </section>
  );
}
