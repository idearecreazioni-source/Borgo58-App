import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { importaRicettaDaLink } from "../lib/api/bozzeRicetta";
import { spesaAiDelMese } from "../lib/api/assistenteFoto";
import { nuovoGesto } from "../lib/calcoli/bozzeRicetta";
import { formatEUR } from "../lib/constants";
import {
  COSTO_STIMATO_A_RICETTA,
  estraiLink,
  memoriaImport,
  separaGiaImportati,
} from "../lib/calcoli/linkInBlocco";

const bottone = "tocco-bottone rounded border border-stone-300 px-4 text-b58-charcoal disabled:opacity-50";

// Importa i link uno alla volta, con la stessa strada di un link solo. Al
// tetto di spesa si ferma (scelta di Alessio del 25/12/2026).
export default function ImportaInBlocco({ bozze, onFinito, onInCorso }) {
  const [testo, setTesto] = useState("");
  const [giro, setGiro] = useState(null); // { totale, fatti, riusciti, falliti, fermato }
  const [inCorso, setInCorso] = useState(false);
  const ferma = useRef(false);
  const occupato = useRef(false);
  const [fermando, setFermando] = useState(false);

  useEffect(() => {
    ferma.current = false;
    return () => {
      ferma.current = true; // uscendo dalla pagina non se ne leggono altri
    };
  }, []);

  // Chi ci ospita non deve poter nascondere un'importazione in corso.
  useEffect(() => {
    onInCorso?.(inCorso);
  }, [inCorso, onInCorso]);

  useEffect(() => {
    if (!inCorso) return undefined;
    const avvisa = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", avvisa);
    return () => window.removeEventListener("beforeunload", avvisa);
  }, [inCorso]);

  const trovati = estraiLink(testo);
  const { nuovi, giaImportati } = separaGiaImportati(trovati, bozze);

  const importa = async (daFare) => {
    if (occupato.current || daFare.length === 0) return;
    occupato.current = true;
    ferma.current = false;
    setFermando(false);
    setInCorso(true);
    const riusciti = [];
    const falliti = [];
    let fatti = 0;
    let fermato = "";
    let diFila = 0;
    const mostra = () =>
      setGiro({ totale: daFare.length, fatti, riusciti: [...riusciti], falliti: [...falliti], fermato });
    mostra();
    for (const l of daFare) {
      if (ferma.current) {
        fermato = "Ti sei fermato.";
        break;
      }
      try {
        const spesa = await spesaAiDelMese();
        if (spesa?.blocca) {
          fermato = `${spesa.frase ?? "La spesa del mese ha raggiunto il tetto."} Mi sono fermato.`;
          break;
        }
      } catch (e) {
        fermato = `Non riesco a leggere la spesa dell'assistente, quindi mi fermo: ${e.message}`;
        break;
      }
      // «Ferma» premuto mentre si leggeva la spesa: non parte un'altra lettura.
      if (ferma.current) {
        fermato = "Ti sei fermato.";
        break;
      }
      // Un gesto per link: «Riprova» sullo stesso link non fa una seconda bozza.
      if (!memoriaImport.gesti.has(l.chiave)) memoriaImport.gesti.set(l.chiave, nuovoGesto());
      // Segnato subito: se si esce e si torna mentre è in volo, non riparte.
      memoriaImport.presi.add(l.chiave);
      try {
        const { bozzaId, avviso } = await importaRicettaDaLink(l.url, memoriaImport.gesti.get(l.chiave));
        riusciti.push({ ...l, bozzaId, avviso });
        diFila = 0;
      } catch (e) {
        memoriaImport.presi.delete(l.chiave);
        falliti.push({ ...l, motivo: e.message });
        diFila += 1;
      }
      fatti += 1;
      mostra();
      if (diFila >= 3 && fatti < daFare.length) {
        // Un guasto che si ripete si pagherebbe a ogni link.
        fermato = "Tre di fila non sono riuscite: mi fermo, controlla il motivo.";
        break;
      }
    }
    mostra();
    occupato.current = false;
    setInCorso(false);
    await onFinito?.();
  };

  return (
    <details className="mb-4">
      <summary className="tocco-riga cursor-pointer text-stone-600">Tanti link insieme</summary>
      <label className="mt-2 flex flex-col">
        <span className="text-stone-600">Incolla l&apos;elenco (va bene anche tutto il file «Link Clove»)</span>
        <textarea
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
            setGiro(null);
          }}
          disabled={inCorso}
          rows={5}
          className="rounded border border-stone-300 p-3"
        />
      </label>
      {/* Mentre importa conta il riquadro sotto: questa riga cambierebbe a ogni ricetta. */}
      {testo.trim() && !inCorso && (
        <p className="mt-2 text-b58-charcoal">
          {trovati.length === 0
            ? "Non ho trovato nessun link di Clove."
            : bozze === null
              ? `Ho trovato ${trovati.length} link. Aspetto l'elenco delle bozze per non fare doppioni.`
              : `Ho trovato ${trovati.length} link: ${giaImportati.length} già importati, ${nuovi.length} da leggere, costo stimato circa ${formatEUR(nuovi.length * COSTO_STIMATO_A_RICETTA)}.`}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {inCorso ? (
          <button
            key="ferma"
            type="button"
            className={bottone}
            disabled={fermando}
            onClick={() => {
              ferma.current = true;
              setFermando(true);
            }}
          >
            {fermando ? "Mi fermo dopo questa…" : "Ferma dopo questa"}
          </button>
        ) : (
          <button
            key="importa"
            type="button"
            disabled={bozze === null || nuovi.length === 0}
            onClick={() => importa(nuovi)}
            className="tocco-bottone rounded bg-b58-azione px-5 text-b58-sul-colore disabled:opacity-50"
          >
            Importa {nuovi.length > 0 ? nuovi.length : ""} ricette
          </button>
        )}
      </div>

      {giro && (
        <div className="mt-3 rounded border border-stone-300 p-3">
          <p role="status" className="text-b58-charcoal">
            {inCorso
              ? `Sto leggendo: ${giro.fatti} di ${giro.totale}. Resta su questa pagina: uscendo si ferma.`
              : `Finito: ${giro.riusciti.length} importate come bozze, ${giro.falliti.length} non riuscite, su ${giro.totale}.`}
          </p>
          {!inCorso && giro.fermato && (
            <p role="alert" className="mt-1 text-amber-900">
              {giro.fermato} Ne restano {giro.totale - giro.fatti} da leggere.
            </p>
          )}
          {giro.riusciti.length > 0 && (
            <ul className="mt-2 space-y-1">
              {giro.riusciti.map((r) => (
                <li key={r.chiave} className="break-all">
                  {inCorso ? (
                    r.url
                  ) : (
                    <Link to={`/ricettario/bozze/${r.bozzaId}`} className="underline">
                      {r.url}
                    </Link>
                  )}
                  {r.avviso && <span className="block text-amber-900">{r.avviso}</span>}
                </li>
              ))}
            </ul>
          )}
          {giro.falliti.length > 0 && (
            <>
              <p className="mt-2 font-semibold text-b58-charcoal">Non riuscite</p>
              <ul className="space-y-1">
                {giro.falliti.map((f) => (
                  <li key={f.chiave} className="break-all text-red-700">
                    {f.url}: {f.motivo}
                  </li>
                ))}
              </ul>
              {!inCorso && (
                <button type="button" className={`${bottone} mt-2`} onClick={() => importa(giro.falliti)}>
                  Riprova le non riuscite
                </button>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}
