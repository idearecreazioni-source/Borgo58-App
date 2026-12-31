import { useRef, useState } from "react";
import CampoAutosalvato from "./CampoAutosalvato";
import { TEMPERATURE, gradiDopo, haGradi, momentoDi, voceGrado } from "../lib/calcoli/conservazione";

const campo = "w-full tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";

function Voce({ grado }) {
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

/** In stampa: una tabella sola per tutte le parti della ricetta. */
export function TabellaConservazione({ parti }) {
  if (parti.length === 0) return null;
  const cella = "border border-b58-charcoal/30 px-2 py-1 align-top";
  return (
    <section className="hidden print:block">
      <h2 className="mb-2 font-display font-semibold text-b58-charcoal">Conservazione</h2>
      <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full testo-sala text-b58-charcoal">
        <thead>
          <tr className="text-left">
            <th scope="col" className={cella}>Parte</th>
            {TEMPERATURE.map((t) => (
              <th key={t.chiave} scope="col" className={cella}>{t.titolo}</th>
            ))}
            <th scope="col" className={cella}>Rigenerazione</th>
          </tr>
        </thead>
        <tbody>
          {parti.map(({ id, nome, ricetta }) => {
            const note = [momentoDi(ricetta), String(ricetta.conservazione ?? "").trim()].filter(Boolean).join(" ");
            return (
              <tr key={id} className="break-inside-avoid">
                <th scope="row" className={`${cella} text-left font-medium`}>
                  {nome}
                  {note && <span className="block whitespace-pre-line font-normal">{note}</span>}
                </th>
                {TEMPERATURE.map((t) => (
                  <td key={t.chiave} className={cella}>
                    {haGradi(ricetta) ? <Voce grado={ricetta.conservazione_gradi[t.chiave]} /> : "—"}
                  </td>
                ))}
                <td className={`${cella} whitespace-pre-line`}>{ricetta.rigenerazione?.trim() || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </section>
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
            {grado.stato && (
              <CampoAutosalvato
                value={grado.come ?? ""}
                etichetta={`${grado.stato === "no" ? "Perché no" : "Come"}, ${t.titolo}`}
                placeholder={grado.stato === "no" ? "perché no" : "come, es. in contenitore chiuso"}
                righe={2}
                maxLength={400}
                className={campo}
                onSave={(v) => salva(t.chiave, { come: v })}
              />
            )}
          </div>
        );
      })}
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
    </fieldset>
  );
}
