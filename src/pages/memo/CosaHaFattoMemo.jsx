import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DatoNonLetto from "../../components/DatoNonLetto";
import { azioniDellaDettatura, dettatureRecenti } from "../../lib/api/voce";

// =====================================================================
// COSA HA FATTO MEMO — la traccia (MEMO fase B1, dicembre 2026)
// =====================================================================
// Ogni volta che Alessio ha parlato: cosa ha detto, cosa MEMO ne ha ricavato,
// quanto è costato e come è finita ogni azione. Sola lettura: da qui non si
// scrive niente e non si annulla niente.
//
// ⚠️ «NON LO SO» NON È «NIENTE»: una lettura fallita si dice, con «Riprova».
// ⚠️ IL DETTAGLIO SI LEGGE SOLO QUANDO SI APRE: una dettatura alla volta.

const GIORNI = 30;
const STATI = {
  eseguita: "Fatta",
  in_attesa: "Aspetta il tuo sì",
  annullata: "Annullata",
  fallita: "Non è riuscita",
};
const bottone =
  "tocco-bottone rounded-lg border border-b58-charcoal/15 px-3 testo-sala text-b58-charcoal hover:bg-b58-cream-dark disabled:opacity-50";

const quando = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime())
    ? new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short" }).format(d)
    : "";
};
const euro = (n) => `${Number(n ?? 0).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 5 })} €`;

function Dettaglio({ id }) {
  const [azioni, setAzioni] = useState(null);
  const [errore, setErrore] = useState(false);
  const [tentativo, setTentativo] = useState(0);
  // Una risposta che arriva dopo la chiusura, o dopo un nuovo tentativo, si butta.
  useEffect(() => {
    let attuale = true;
    setErrore(false);
    azioniDellaDettatura(id).then(
      (v) => attuale && setAzioni(v),
      () => attuale && setErrore(true),
    );
    return () => {
      attuale = false;
    };
  }, [id, tentativo]);
  const carica = () => setTentativo((n) => n + 1);

  if (errore) return <DatoNonLetto cosa="le azioni di questa dettatura" onRiprova={carica} />;
  if (!azioni) return <p role="status" className="testo-sala text-b58-charcoal-soft">Leggo…</p>;
  if (azioni.length === 0) {
    return <p className="testo-sala text-b58-charcoal-soft">Da questa dettatura MEMO non ha ricavato nessuna azione.</p>;
  }
  return (
    <ul className="space-y-2">
      {azioni.map((a) => (
        <li key={a.id} className="testo-sala text-b58-charcoal">
          <span className="font-medium">{STATI[a.stato] ?? a.stato}</span> — {a.frase}
          {a.motivo && <span className="block text-b58-charcoal-soft">{a.motivo}</span>}
          {a.errore && <span className="block text-b58-terracotta-dark-testo">{a.errore}</span>}
        </li>
      ))}
    </ul>
  );
}

export default function CosaHaFattoMemo() {
  const [righe, setRighe] = useState(null);
  const [errore, setErrore] = useState(false);
  const [aperta, setAperta] = useState(null);

  const [tentativo, setTentativo] = useState(0);
  useEffect(() => {
    let attuale = true;
    setErrore(false);
    dettatureRecenti(GIORNI).then(
      (v) => attuale && setRighe(v),
      () => attuale && setErrore(true),
    );
    return () => {
      attuale = false;
    };
  }, [tentativo]);
  const carica = () => setTentativo((n) => n + 1);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <Link to="/impostazioni" className="testo-sala text-b58-charcoal-soft hover:underline">
        ← Impostazioni
      </Link>
      <h1 className="font-display text-2xl text-b58-charcoal">Cosa ha fatto MEMO</h1>
      <p className="testo-sala text-b58-charcoal-soft">
        Le cose che hai detto a voce negli ultimi {GIORNI} giorni, cosa ne ha ricavato MEMO e come è finita. Qui si
        legge soltanto: non si cambia niente.
      </p>

      {errore && <DatoNonLetto cosa="le dettature" onRiprova={carica} />}
      {!errore && !righe && (
        <p role="status" className="testo-sala text-b58-charcoal-soft">
          Leggo…
        </p>
      )}
      {righe && righe.length === 0 && (
        <p className="testo-sala text-b58-charcoal">Negli ultimi {GIORNI} giorni non hai dettato niente.</p>
      )}

      {righe && righe.length > 0 && (
        <ul className="space-y-3">
          {righe.map((r) => (
            <li key={r.id} className="rounded-xl bg-b58-parchment p-4 ring-1 ring-b58-charcoal/10 space-y-2">
              <p className="testo-sala text-b58-charcoal-soft">
                {quando(r.quando)} · {r.provenienza === "scorciatoia" ? "dalla Scorciatoia" : "dal gestionale"} ·{" "}
                {euro(r.costo_euro)}
              </p>
              <p className="testo-sala text-b58-charcoal">«{r.testo}»</p>
              <p className="testo-sala text-b58-charcoal-soft">
                {r.azioni === 0
                  ? "Nessuna azione ricavata."
                  : `${r.azioni} azioni: ${r.eseguite} fatte, ${r.in_attesa} da guardare.`}
              </p>
              <button
                type="button"
                className={bottone}
                aria-expanded={aperta === r.id}
                aria-controls={`dettaglio-${r.id}`}
                aria-label={`${aperta === r.id ? "Chiudi" : "Vedi come è andata"}: dettatura del ${quando(r.quando)}`}
                onClick={() => setAperta(aperta === r.id ? null : r.id)}
              >
                {aperta === r.id ? "Chiudi" : "Vedi come è andata"}
              </button>
              <div id={`dettaglio-${r.id}`} aria-live="polite">
                {aperta === r.id && <Dettaglio id={r.id} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
