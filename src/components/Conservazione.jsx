import { useRef, useState } from "react";
import CampoAutosalvato from "./CampoAutosalvato";
import { TEMPERATURE, gradiDopo, haGradi, momentoDi, voceGrado } from "../lib/calcoli/conservazione";

const campo = "w-full tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";

export function Voce({ grado }) {
  const v = voceGrado(grado);
  if (!v) return <span className="text-b58-charcoal-soft">non detto</span>;
  if (v.no) return <span>{v.come ? `No: ${v.come}` : "No"}</span>;
  return (
    <span className="whitespace-pre-line">
      <strong>{v.quanto || "Sì"}</strong>
      {v.come ? `. ${v.come}` : ""}
    </span>
  );
}

/** Le tre temperature di una ricetta; non disegna niente se non sono scritte. */
export function ConservazioneScritta({ ricetta }) {
  const momento = momentoDi(ricetta);
  const gradi = haGradi(ricetta);
  if (!gradi && !momento) return null;
  return (
    <div>
      <p className="font-medium">Conservazione</p>
      {momento && <p className="whitespace-pre-line">{momento}</p>}
      {gradi && (
        <dl className="divide-y divide-b58-charcoal/10">
          {TEMPERATURE.map((t) => (
            <div key={t.chiave} className="py-1 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-3">
              <dt className="text-b58-charcoal-soft">{t.titolo}</dt>
              <dd>
                <Voce grado={ricetta.conservazione_gradi[t.chiave]} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Come si scrivono. `onSalva` riceve `{ conservazione_gradi }` intero. */
export function CampiConservazione({ ricetta, diPreparazione, onSalva }) {
  const [errore, setErrore] = useState("");
  // Un salvataggio ritardato non deve ripartire dai gradi di un attimo prima.
  const ultimo = useRef(ricetta.conservazione_gradi);
  ultimo.current = ricetta.conservazione_gradi;

  const salva = async (chiave, dati) => {
    const nuovo = gradiDopo(ultimo.current, chiave, dati);
    ultimo.current = nuovo;
    try {
      await onSalva({ conservazione_gradi: nuovo });
      setErrore("");
    } catch (e) {
      setErrore(`Conservazione non salvata: ${e.message}`);
    }
  };

  return (
    <fieldset className="space-y-2">
      <legend className="testo-sala-grande font-medium text-b58-charcoal">Conservazione a tre temperature</legend>
      {!diPreparazione && (
        <label className="block testo-sala text-b58-charcoal">
          Si fa al momento (lascia vuoto se si conserva)
          <CampoAutosalvato
            value={ricetta.conservazione_gradi?.momento ?? ""}
            etichetta="Si fa al momento"
            placeholder="es. Il risotto si fa al momento."
            maxLength={400}
            className={campo}
            onSave={(t) => salva("momento", t)}
          />
        </label>
      )}
      {TEMPERATURE.map((t) => {
        const grado = ricetta.conservazione_gradi?.[t.chiave] ?? {};
        return (
          <div key={t.chiave} className="space-y-1 rounded-lg border border-b58-charcoal/10 p-2">
            <label className="flex flex-wrap items-center justify-between gap-2 testo-sala text-b58-charcoal">
              {t.titolo}
              <select
                value={grado.stato ?? ""}
                onChange={(e) => salva(t.chiave, { stato: e.target.value })}
                className={`${campo} w-auto`}
              >
                <option value="">non detto</option>
                <option value="si">si conserva</option>
                <option value="no">no</option>
              </select>
            </label>
            {grado.stato === "si" && (
              <CampoAutosalvato
                value={grado.durata ?? ""}
                etichetta={`Per quanto, ${t.titolo}`}
                placeholder="per quanto, es. 3 giorni"
                maxLength={100}
                className={campo}
                onSave={(v) => salva(t.chiave, { durata: v })}
              />
            )}
            {grado.stato === "si" && (
              <CampoAutosalvato
                key="come"
                value={grado.come ?? ""}
                etichetta={`Come, ${t.titolo}`}
                placeholder="come, es. in contenitore chiuso"
                righe={2}
                maxLength={400}
                className={campo}
                onSave={(v) => salva(t.chiave, { come: v })}
              />
            )}
            {grado.stato === "no" && (
              <CampoAutosalvato
                key="perche"
                value={grado.perche ?? ""}
                etichetta={`Perché no, ${t.titolo}`}
                placeholder="perché no"
                righe={2}
                maxLength={400}
                className={campo}
                onSave={(v) => salva(t.chiave, { perche: v })}
              />
            )}
          </div>
        );
      })}
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
    </fieldset>
  );
}
