import { useState } from "react";
import { chiamaFunzione } from "../lib/chiamaFunzione";

// «Controlla il testo» di MEMO (Fase A): segnala e basta. Non corregge, non
// salva e non blocca la stampa. Si manda SOLO il testo passato qui.
export default function ControllaTesto({ testi }) {
  const [inCorso, setInCorso] = useState(false);
  const [esito, setEsito] = useState(null);
  const pieni = testi.map((t) => (t ?? "").trim()).filter(Boolean);
  const chiave = JSON.stringify(pieni);

  if (pieni.length === 0) return null;

  const controlla = async () => {
    setInCorso(true);
    setEsito(null);
    try {
      const dati = await chiamaFunzione("controlla-testo", { testi: pieni }, "controllare il testo");
      const segnalazioni = dati?.risultato?.segnalazioni;
      if (!Array.isArray(segnalazioni)) throw new Error("MEMO non ha risposto: il testo non è stato controllato.");
      setEsito({ chiave, segnalazioni });
    } catch (e) {
      setEsito({ chiave, errore: e.message });
    } finally {
      setInCorso(false);
    }
  };

  // Un esito vale per il testo che è stato letto: se cambia, sparisce.
  const valido = esito?.chiave === chiave ? esito : null;

  return (
    <div className="print:hidden space-y-2">
      <button
        type="button"
        onClick={controlla}
        disabled={inCorso}
        className="tocco-campo rounded-lg border border-b58-charcoal/20 testo-sala-grande px-4 py-2 text-b58-charcoal disabled:opacity-60"
      >
        {inCorso ? "MEMO sta leggendo…" : "Controlla il testo"}
      </button>
      <div role="status">
        {valido?.errore && (
          <p className="testo-sala text-b58-charcoal bg-b58-terracotta/10 rounded-lg px-3 py-2">{valido.errore}</p>
        )}
        {valido?.segnalazioni?.length === 0 && (
          <p className="testo-sala text-b58-charcoal bg-b58-olive/10 rounded-lg px-3 py-2">MEMO non ha trovato errori.</p>
        )}
        {valido?.segnalazioni?.length > 0 && (
          <ul className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 space-y-1">
            {valido.segnalazioni.map((s, i) => (
              <li key={i}>
                «{s.sbagliato}» → <strong>«{s.proposta}»</strong>
                {s.motivo && <span className="text-b58-charcoal-soft"> ({s.motivo})</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
