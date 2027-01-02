import { useCallback, useEffect, useState } from "react";
import { aggiungiAppunto, listAppunti, togliAppunto } from "../lib/api/appuntiRicetta";

const TIPI = [
  { tipo: "cambiamento", titolo: "Cosa è cambiato e perché", nuovo: "Nuovo cambiamento" },
  { tipo: "dubbio", titolo: "Dubbi", nuovo: "Nuovo dubbio" },
  { tipo: "nota", titolo: "Note", nuovo: "Nuova nota" },
];
const data = (il) => new Date(`${il}T12:00:00`).toLocaleDateString("it-IT");

/** Solo per il titolare. In stampa non esce: il foglio va in cucina. */
export default function AppuntiRicetta({ recipeId, modificabile = false }) {
  const [righe, setRighe] = useState([]);
  const [testi, setTesti] = useState({});
  const [errore, setErrore] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [daTogliere, setDaTogliere] = useState(null);
  // Nella scheda da leggere restano chiusi: il telefono passa anche di mano.
  const [aperti, setAperti] = useState(false);

  const carica = useCallback(async () => {
    try {
      setRighe(await listAppunti(recipeId));
      setErrore("");
    } catch (e) {
      setErrore(`Non riesco a leggere gli appunti: ${e.message}`);
    }
  }, [recipeId]);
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
      setErrore(e.message);
      return false;
    } finally {
      setInCorso(false);
    }
  };

  if (!modificabile && !righe.length && !errore) return null;

  if (!modificabile && !aperti) {
    return (
      <button
        type="button"
        onClick={() => setAperti(true)}
        className="print:hidden tocco-bottone rounded-lg border border-b58-charcoal/20 px-4 testo-sala text-b58-charcoal"
      >
        Appunti del titolare
      </button>
    );
  }

  return (
    <div className="print:hidden space-y-3">
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      {TIPI.map(({ tipo, titolo, nuovo }) => {
        const sue = righe.filter((r) => r.tipo === tipo);
        if (!modificabile && !sue.length) return null;
        const testo = testi[tipo] ?? "";
        return (
          <section key={tipo}>
            <h3 className="testo-sala-grande font-medium text-b58-charcoal">{titolo}</h3>
            <ul className="divide-y divide-b58-charcoal/10">
              {sue.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 py-1 testo-sala text-b58-charcoal">
                  <span className="whitespace-pre-line">
                    <span className="text-b58-charcoal-soft">{data(r.il)} · </span>
                    {r.testo}
                  </span>
                  {modificabile && (
                    <button
                      type="button"
                      aria-label={daTogliere === r.id ? `Confermi di togliere: ${r.testo}` : `Togli: ${r.testo}`}
                      disabled={inCorso}
                      onClick={async () => {
                        if (daTogliere !== r.id) return setDaTogliere(r.id);
                        await gesto(() => togliAppunto(r.id));
                        setDaTogliere(null);
                      }}
                      className="tocco-bottone shrink-0 rounded-lg border border-b58-charcoal/15 px-3"
                    >
                      {daTogliere === r.id ? "Togliere?" : "✕"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {modificabile && (
              <div className="mt-1 flex gap-2">
                <input
                  value={testo}
                  maxLength={2000}
                  aria-label={nuovo}
                  placeholder={nuovo}
                  onChange={(e) => setTesti((t) => ({ ...t, [tipo]: e.target.value }))}
                  className="min-w-0 flex-1 tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal"
                />
                <button
                  type="button"
                  disabled={inCorso || !testo.trim()}
                  onClick={async () => {
                    if (await gesto(() => aggiungiAppunto(recipeId, tipo, testo.trim())))
                      setTesti((t) => ({ ...t, [tipo]: "" }));
                  }}
                  className="tocco-bottone rounded-lg border border-b58-charcoal/20 px-4 testo-sala text-b58-charcoal disabled:opacity-50"
                >
                  Aggiungi
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
