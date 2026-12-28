import { useState } from "react";
import CampoAutosalvato from "./CampoAutosalvato";
import { NOTE_PREPARAZIONE, pesoDalCampo } from "../lib/calcoli/noteCucina";

const campo = "w-full tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";

/** Come si leggono: solo quelle scritte. */
export function NoteCucina({ ricetta }) {
  const piene = NOTE_PREPARAZIONE.filter((n) => ricetta?.[n.campo]?.trim());
  const peso = ricetta?.peso_porzione_g;
  if (!piene.length && peso == null) return null;
  return (
    <dl className="space-y-2 testo-sala text-b58-charcoal">
      {peso != null && (
        <div>
          <dt className="font-medium">Peso a porzione</dt>
          <dd>{Number(peso).toLocaleString("it-IT")} g</dd>
        </div>
      )}
      {piene.map((n) => (
        <div key={n.campo}>
          <dt className="font-medium">{n.titolo}</dt>
          <dd className="whitespace-pre-line">{ricetta[n.campo]}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Come si scrivono: la preparazione ha le note, il piatto il peso. */
export function CampiNoteCucina({ ricetta, diPreparazione, onSalva }) {
  const [errore, setErrore] = useState("");
  const salva = async (dati) => {
    try {
      await onSalva(dati);
      setErrore("");
    } catch (e) {
      setErrore(e.message);
    }
  };
  return (
    <div className="space-y-2">
      {diPreparazione ? (
        NOTE_PREPARAZIONE.map((n) => (
          <label key={n.campo} className="block testo-sala text-b58-charcoal">
            {n.titolo}
            <CampoAutosalvato
              value={ricetta[n.campo] ?? ""}
              etichetta={n.titolo}
              righe={2}
              className={campo}
              onSave={(t) => salva({ [n.campo]: t.slice(0, 2000) || null })}
            />
          </label>
        ))
      ) : (
        <label className="block testo-sala text-b58-charcoal">
          Peso a porzione, in grammi
          <CampoAutosalvato
            value={ricetta.peso_porzione_g == null ? "" : String(Number(ricetta.peso_porzione_g)).replace(".", ",")}
            etichetta="Peso a porzione, in grammi"
            className={campo}
            onSave={(t) => {
              const esito = pesoDalCampo(t);
              if (esito.errore) setErrore(esito.errore);
              else salva({ peso_porzione_g: esito.valore });
            }}
          />
        </label>
      )}
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
    </div>
  );
}
