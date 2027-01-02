import { useCallback, useEffect, useState } from "react";
import { aggiungiCommento, correggiCommento, listCommenti, togliCommento } from "../lib/api/commentiBozza";
import { senzaInglese } from "../lib/calcoli/erroriDiRete";
import ConfermaDistruttiva from "./ConfermaDistruttiva";

const data = (il) => new Date(`${il}T12:00:00`).toLocaleDateString("it-IT");
const campo = "min-w-0 flex-1 tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";
const tasto = "tocco-bottone rounded-lg border border-b58-charcoal/20 px-3 testo-sala text-b58-charcoal disabled:opacity-50";

/** Commenti con la data, uno sotto l'altro: il più vecchio in alto. */
export default function CommentiBozza({ bozzaId }) {
  const [righe, setRighe] = useState([]);
  const [testo, setTesto] = useState("");
  const [corretto, setCorretto] = useState(null); // { id, testo }
  const [errore, setErrore] = useState("");
  const [inCorso, setInCorso] = useState(false);

  const carica = useCallback(async () => {
    try {
      setRighe(await listCommenti(bozzaId));
      setErrore("");
    } catch (e) {
      setErrore(senzaInglese(e, "leggere i commenti"));
    }
  }, [bozzaId]);
  useEffect(() => {
    carica();
  }, [carica]);

  const gesto = async (azione) => {
    setInCorso(true);
    try {
      await azione();
      await carica();
      return true;
    } catch (e) {
      setErrore(senzaInglese(e, "salvare il commento"));
      return false;
    } finally {
      setInCorso(false);
    }
  };

  return (
    <section className="mb-6 space-y-2">
      <h2 className="testo-sala-grande font-medium text-b58-charcoal">Commenti</h2>
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      <ul className="divide-y divide-b58-charcoal/10">
        {righe.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-2 py-1 testo-sala text-b58-charcoal">
            {corretto?.id === r.id ? (
              <>
                <textarea
                  aria-label="Correggi il commento"
                  maxLength={2000}
                  value={corretto.testo}
                  onChange={(e) => setCorretto({ id: r.id, testo: e.target.value })}
                  className={`${campo} basis-full`}
                />
                <button
                  type="button"
                  disabled={inCorso || !corretto.testo.trim()}
                  className={tasto}
                  onClick={async () => {
                    if (await gesto(() => correggiCommento(r.id, corretto.testo.trim()))) setCorretto(null);
                  }}
                >
                  Salva
                </button>
                <button type="button" className={tasto} onClick={() => setCorretto(null)}>Annulla</button>
              </>
            ) : (
              <>
                <span className="flex-1 whitespace-pre-line">
                  <span className="text-b58-charcoal-soft">{data(r.il)} · </span>
                  {r.testo}
                </span>
                <button type="button" className={tasto} aria-label={`Correggi: ${r.testo}`} onClick={() => setCorretto({ id: r.id, testo: r.testo })}>
                  Correggi
                </button>
                <ConfermaDistruttiva
                  etichetta="Togli"
                  domanda="Togliere questo commento?"
                  etichettaConferma="Sì, togli"
                  disabilitato={inCorso}
                  onConferma={() => gesto(() => togliCommento(r.id))}
                />
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <textarea
          aria-label="Nuovo commento"
          placeholder="Nuovo commento"
          maxLength={2000}
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          className={campo}
        />
        <button
          type="button"
          disabled={inCorso || !testo.trim()}
          className={tasto}
          onClick={async () => {
            if (await gesto(() => aggiungiCommento(bozzaId, testo.trim()))) setTesto("");
          }}
        >
          Aggiungi
        </button>
      </div>
    </section>
  );
}
