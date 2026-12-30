import { useEffect, useRef, useState } from "react";
import { createTask } from "../lib/api/tasks";
import { avvisaDatiCambiati } from "../lib/datiCambiati";

// =====================================================================
// LA SCHEDA DEL PROMEMORIA — la chat di MEMO propone, Alessio decide (C1)
// =====================================================================
// ⚠️ MEMO NON HA SCRITTO NIENTE. La scheda mostra cosa verrebbe scritto in
//    Agenda; l'impegno nasce solo da «Sì», e con lo stesso gesto di un
//    impegno creato a mano (createTask: stesse regole del database).
// ⚠️ UNA VOLTA SOLA: un secondo tocco, anche velocissimo, non crea un
//    secondo impegno. «Sì» e «No» valgono una volta e poi spariscono.
// ⚠️ SE LA SCRITTURA FALLISCE SI DICE, e i pulsanti tornano: non si scambia
//    un rifiuto per un «fatto».

const dataPerEsteso = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
};

const bottone =
  "tocco-bottone rounded-lg border border-b58-charcoal/15 px-3 testo-sala text-b58-charcoal hover:bg-b58-cream-dark disabled:opacity-50";
const bottonePrimario =
  "tocco-bottone rounded-lg bg-b58-azione px-4 testo-sala font-medium text-white hover:opacity-90 disabled:opacity-50";

export default function SchedaPromemoria({ proposta }) {
  const [stato, setStato] = useState("scelta"); // scelta | scritto | scartato
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const bloccoSincrono = useRef(false);
  const esitoRef = useRef(null);

  // Dopo «Sì» o «No» i pulsanti spariscono: il fuoco va sull'esito, non si perde sulla pagina.
  useEffect(() => {
    if (stato !== "scelta") esitoRef.current?.focus();
  }, [stato]);

  const conferma = async () => {
    if (bloccoSincrono.current) return;
    bloccoSincrono.current = true;
    setLavoro(true);
    setErrore("");
    try {
      await createTask({
        title: proposta.titolo.slice(0, 200),
        due_date: proposta.data,
        ...(proposta.ora ? { due_time: proposta.ora } : {}),
        priority: "media",
        status: "da_fare",
        category: "altro",
        origine_modulo: "chat_memo",
      });
      setStato("scritto");
      avvisaDatiCambiati();
    } catch {
      bloccoSincrono.current = false;
      setErrore("Non sono riuscito a scriverlo in Agenda: non è stato salvato niente. Riprova.");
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
    <section aria-label="Promemoria proposto da MEMO" className="mt-3 rounded-xl border border-b58-charcoal/15 bg-b58-parchment p-3 space-y-2">
      <p className="testo-sala font-medium text-b58-charcoal">Promemoria da scrivere in Agenda</p>
      <p className="testo-sala text-b58-charcoal-soft">Proposto da MEMO: se non l'hai chiesto tu, premi No.</p>
      <p className="testo-sala text-b58-charcoal">{proposta.titolo}</p>
      <p className="testo-sala text-b58-charcoal-soft">
        {dataPerEsteso(proposta.data)}
        {proposta.ora ? `, ore ${proposta.ora}` : ""}
      </p>
      {stato === "scelta" && (
        <div className="flex gap-2">
          <button type="button" className={bottonePrimario} disabled={lavoro} onClick={conferma}>
            Sì, scrivilo
          </button>
          <button type="button" className={bottone} disabled={lavoro} onClick={scarta}>
            No
          </button>
        </div>
      )}
      {/* Il riquadro dell'esito c'è sempre: un annuncio aggiunto insieme al suo contenuto non sempre viene letto. */}
      <p ref={esitoRef} tabIndex={-1} role="status" className="testo-sala text-b58-charcoal outline-none">
        {stato === "scritto" ? "Scritto in Agenda." : stato === "scartato" ? "Non scritto: scheda scartata." : ""}
      </p>
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
    </section>
  );
}
