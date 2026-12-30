import { useEffect, useRef, useState } from "react";
import { decidiPropostaMemo } from "../lib/api/chatMemo";
import { cosaSiFa, righeDellaScheda } from "../lib/calcoli/schedaModifica";

// Una modifica preparata da MEMO. Si vede tutto quello che cambia; si scrive solo col «Sì», e lo fa il server
// con ciò che è stato mostrato (la pagina manda solo il numero della proposta).

const bottone =
  "tocco-bottone rounded-lg border border-b58-charcoal/15 px-3 testo-sala text-b58-charcoal hover:bg-b58-cream-dark disabled:opacity-50";
const bottonePrimario =
  "tocco-bottone rounded-lg bg-b58-azione px-4 testo-sala font-medium text-white hover:opacity-90 disabled:opacity-50";

export default function SchedaModificaMemo({ proposta }) {
  const [esito, setEsito] = useState(proposta.esito ?? null);
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const bloccoSincrono = useRef(false);
  const esitoRef = useRef(null);
  const { scheda } = proposta;

  useEffect(() => {
    if (esito && esito !== proposta.esito) esitoRef.current?.focus();
  }, [esito, proposta.esito]);

  const rispondi = async (si) => {
    if (bloccoSincrono.current) return;
    bloccoSincrono.current = true;
    setLavoro(true);
    setErrore("");
    try {
      setEsito(await decidiPropostaMemo(proposta.id, si));
    } catch (e) {
      // Il server esegue una volta sola: riprovare è sicuro, al massimo risponde «avevi già risposto».
      bloccoSincrono.current = false;
      setErrore(e.message);
    } finally {
      setLavoro(false);
    }
  };

  return (
    <section aria-label="Modifica proposta da MEMO" className="mt-3 rounded-xl border border-b58-charcoal/15 bg-b58-parchment p-3 space-y-2">
      <p className="testo-sala font-medium text-b58-charcoal">MEMO vuole cambiare i dati</p>
      <p className="testo-sala text-b58-charcoal break-words">{scheda.spiegazione}</p>
      <p className="testo-sala text-b58-charcoal-soft break-words">
        {cosaSiFa(scheda)}
      </p>
      {scheda.diretta && (
        <p role="note" className="rounded-lg bg-b58-gold/15 px-2 py-2 testo-sala text-b58-charcoal">
          <strong>Scrittura diretta:</strong> non passa dalle regole di una pagina del gestionale.
          {scheda.perche_diretta ? ` ${scheda.perche_diretta}` : ""}
        </p>
      )}
      <ul className="max-h-60 overflow-y-auto testo-sala text-b58-charcoal-soft break-words">
        {righeDellaScheda(scheda).map((riga, i) => (
          <li key={i}>{riga}</li>
        ))}
      </ul>
      {!esito && (
        <div className="flex gap-2">
          <button type="button" className={bottonePrimario} disabled={lavoro} onClick={() => rispondi(true)}>
            {lavoro ? "Sto eseguendo…" : "Sì, fallo"}
          </button>
          <button type="button" className={bottone} disabled={lavoro} onClick={() => rispondi(false)}>
            No
          </button>
        </div>
      )}
      <p ref={esitoRef} tabIndex={-1} role="status" className="testo-sala text-b58-charcoal outline-none break-words">
        {esito?.frase ?? ""}
      </p>
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
    </section>
  );
}
