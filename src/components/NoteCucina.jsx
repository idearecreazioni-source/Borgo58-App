import { useState } from "react";
import CampoAutosalvato from "./CampoAutosalvato";
import { CampiConservazione, ConservazioneScritta } from "./Conservazione";
import { haGradi, momentoDi } from "../lib/calcoli/conservazione";
import { NOTE_PREPARAZIONE, pesoDalCampo } from "../lib/calcoli/noteCucina";

const campo = "w-full tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";

/**
 * Come si leggono: solo quelle scritte. Con `tabellaInStampa` conservazione e
 * rigenerazione non escono sul foglio qui: stanno nella tabella unica.
 */
export function NoteCucina({ ricetta, studio = true, tabellaInStampa = false }) {
  // La nota sulla resa dice da dove viene il numero: sta con l'origine delle dosi.
  const piene = NOTE_PREPARAZIONE.filter((n) => ricetta?.[n.campo]?.trim() && (studio || n.campo !== "resa_nota"));
  const peso = ricetta?.peso_porzione_g;
  const gradi = haGradi(ricetta) || Boolean(momentoDi(ricetta));
  if (!piene.length && peso == null && !gradi) return null;
  const nellaTabella = tabellaInStampa ? "print:hidden" : "";
  const voce = (n) => (
    <div key={n.campo} className={n.campo === "conservazione" || n.campo === "rigenerazione" ? nellaTabella : ""}>
      <dt className="font-medium">{n.campo === "conservazione" && gradi ? "Nota sulla conservazione" : n.titolo}</dt>
      <dd className="whitespace-pre-line">{ricetta[n.campo]}</dd>
    </div>
  );
  return (
    <div className="space-y-2 testo-sala text-b58-charcoal">
      {(peso != null || piene.some((n) => n.campo === "resa_nota")) && (
        <dl className="space-y-2">
          {peso != null && (
            <div>
              <dt className="font-medium">Peso a porzione</dt>
              <dd>{Number(peso).toLocaleString("it-IT")} g</dd>
            </div>
          )}
          {piene.filter((n) => n.campo === "resa_nota").map(voce)}
        </dl>
      )}
      {gradi && (
        <div className={nellaTabella}>
          <ConservazioneScritta ricetta={ricetta} />
        </div>
      )}
      <dl className="space-y-2 empty:hidden">{piene.filter((n) => n.campo !== "resa_nota").map(voce)}</dl>
    </div>
  );
}

/** Come si scrivono: la preparazione ha tutte le note; il piatto il peso e la conservazione. */
export function CampiNoteCucina({ ricetta, diPreparazione, onSalva }) {
  // Un errore per campo: il salvataggio riuscito di un altro non lo nasconde.
  const [errori, setErrori] = useState({});
  const dici = (titolo, testo) => setErrori((e) => ({ ...e, [titolo]: testo }));
  const salva = async (titolo, dati) => {
    try {
      await onSalva(dati);
      dici(titolo, "");
    } catch (e) {
      dici(titolo, `Non salvato: ${e.message}`);
    }
  };
  return (
    <div className="space-y-2">
      {!diPreparazione && (
        <label className="block testo-sala text-b58-charcoal">
          Peso a porzione, in grammi
          <CampoAutosalvato
            value={ricetta.peso_porzione_g == null ? "" : String(Number(ricetta.peso_porzione_g)).replace(".", ",")}
            etichetta="Peso a porzione, in grammi"
            className={campo}
            onSave={(t) => {
              const esito = pesoDalCampo(t);
              if (esito.errore) dici("Peso", esito.errore);
              else salva("Peso", { peso_porzione_g: esito.valore });
            }}
          />
        </label>
      )}
      <CampiConservazione ricetta={ricetta} diPreparazione={diPreparazione} onSalva={onSalva} />
      {NOTE_PREPARAZIONE.filter((n) => diPreparazione || n.campo === "conservazione" || n.campo === "rigenerazione").map((n) => (
        <label key={n.campo} className="block testo-sala text-b58-charcoal">
          {n.campo === "conservazione" ? "Nota sulla conservazione" : n.titolo}
          <CampoAutosalvato
            value={ricetta[n.campo] ?? ""}
            etichetta={n.campo === "conservazione" ? "Nota sulla conservazione" : n.titolo}
            righe={2}
            maxLength={2000}
            className={campo}
            onSave={(t) => salva(n.titolo, { [n.campo]: t || null })}
          />
        </label>
      ))}
      {Object.entries(errori)
        .filter(([, testo]) => testo)
        .map(([titolo, testo]) => (
          <p key={titolo} role="alert" className="testo-sala text-b58-terracotta-dark-testo">
            {titolo}: {testo}
          </p>
        ))}
    </div>
  );
}
