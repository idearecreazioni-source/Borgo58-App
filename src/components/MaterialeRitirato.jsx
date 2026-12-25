import { useState } from "react";
import ConfermaDistruttiva from "./ConfermaDistruttiva";
import { formatDate, formatEUR, oggiLocale } from "../lib/constants";
import { leggiImporto } from "../lib/calcoli/pianoInvestimento";
import { materialiPerVoce } from "../lib/calcoli/materiali";

const campo = "testo-sala mt-1 w-full rounded-md border border-stone-300 p-2";
const bottone = "tocco-bottone testo-sala rounded-lg border border-b58-charcoal/20 px-4 text-b58-charcoal disabled:opacity-50";

// Il nome di una voce come si legge nel piano: «Madre › Sottovoce».
const nomeVoce = (v, voci) => {
  const madre = v.madre_id ? voci.find((m) => m.id === v.madre_id) : null;
  return `${madre ? `${madre.descrizione} › ` : ""}${v.descrizione}${v.archiviata_il ? " (archiviata)" : ""}`;
};

/** Il modulo di un promemoria che è materiale ritirato e non pagato. */
export function ModuloMateriale({ promemoria, iniziale, voci, occupato, onSalva, onAnnulla }) {
  const [data, setData] = useState(iniziale?.data ?? oggiLocale());
  const [descrizione, setDescrizione] = useState(iniziale?.descrizione ?? (promemoria.testo ?? "").slice(0, 500));
  const [importo, setImporto] = useState(
    iniziale?.importo_ivato != null ? String(iniziale.importo_ivato).replace(".", ",") : ""
  );
  const [voceId, setVoceId] = useState(iniziale?.piano_voce_id ?? "");
  const [errore, setErrore] = useState("");

  const salva = (e) => {
    e.preventDefault();
    const valore = leggiImporto(importo);
    if (!descrizione.trim()) return setErrore("Scrivi che materiale è.");
    if (importo.trim() && !(valore > 0)) return setErrore("Il valore non si capisce: scrivilo come 120,50 o lascialo vuoto.");
    setErrore("");
    onSalva({ promemoriaId: promemoria.id, data, descrizione: descrizione.trim(), importo: valore, voceId: voceId || null });
  };

  return (
    <form onSubmit={salva} aria-label="Materiale ritirato" className="mt-3 space-y-2 rounded-lg border border-stone-300 p-3">
      <p className="testo-sala text-b58-charcoal">
        <strong>Non è pagato:</strong> non muove cassa né costi. Conterà solo la fattura finale.
      </p>
      <label className="block">
        <span className="testo-sala text-b58-charcoal">Che materiale è</span>
        <input value={descrizione} onChange={(e) => setDescrizione(e.target.value)} maxLength={500} className={campo} />
      </label>
      <label className="block">
        <span className="testo-sala text-b58-charcoal">Ritirato il</span>
        <input
          type="date"
          required
          value={data}
          onChange={(e) => setData(e.target.value)}
          className="testo-sala mt-1 rounded-md border border-stone-300 p-2 campo-data block"
        />
      </label>
      <label className="block">
        <span className="testo-sala text-b58-charcoal">Valore in euro, IVA compresa (se lo sai)</span>
        <input inputMode="decimal" value={importo} onChange={(e) => setImporto(e.target.value)} className={campo} />
      </label>
      <label className="block">
        <span className="testo-sala text-b58-charcoal">Voce del piano (se la sai)</span>
        <select value={voceId} onChange={(e) => setVoceId(e.target.value)} className={campo}>
          <option value="">Nessuna per ora</option>
          {voci
            // Quella già scelta resta nell'elenco anche se poi è stata archiviata.
            .filter((v) => !v.archiviata_il || v.id === iniziale?.piano_voce_id)
            .map((v) => (
              <option key={v.id} value={v.id}>{`${v.gruppo} · ${nomeVoce(v, voci)}`}</option>
            ))}
        </select>
      </label>
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={occupato} className="tocco-azione testo-sala rounded-lg bg-b58-inverso px-4 font-medium text-white disabled:opacity-50">
          Segna il materiale
        </button>
        <button type="button" onClick={onAnnulla} className={bottone}>Annulla</button>
      </div>
    </form>
  );
}

/** Tutto il materiale ritirato, voce per voce, con quanto era previsto. */
export function ElencoMateriali({ materiali, voci, occupato, onTogli, onSalva }) {
  const [correggo, setCorreggo] = useState(null);
  if (!materiali?.length) return null;
  const perVoce = materialiPerVoce(materiali);
  const voce = new Map(voci.map((v) => [v.id, v]));
  return (
    <>
      <h2 className="font-display text-xl text-b58-charcoal mt-8 mb-2">Materiale ritirato, non pagato</h2>
      <ul className="space-y-3">
        {[...perVoce.entries()].map(([id, t]) => (
          <li key={id ?? "senza"} className="rounded-lg border border-stone-300 p-3">
            <p className="testo-sala font-medium text-b58-charcoal">
              {voce.has(id) ? nomeVoce(voce.get(id), voci) : "Senza voce del piano"}: ritirato finora {formatEUR(t.totale)}
              {voce.has(id) ? ` su ${formatEUR(voce.get(id).importo_ivato)} previsti` : ""}
              {t.senzaValore > 0 ? ` (più ${t.senzaValore} senza valore)` : ""}
            </p>
            <ul className="mt-1 space-y-2">
              {materiali.filter((m) => (m.piano_voce_id ?? null) === id).map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="testo-sala text-b58-charcoal break-words min-w-0">
                    {formatDate(m.data)} · {m.descrizione}
                    {m.importo_ivato != null ? ` · ${formatEUR(m.importo_ivato)}` : ""}
                  </span>
                  <button
                    type="button"
                    disabled={occupato}
                    aria-expanded={correggo === m.id}
                    aria-label={`Correggi ${m.descrizione}`}
                    onClick={() => setCorreggo((c) => (c === m.id ? null : m.id))}
                    className={bottone}
                  >
                    Correggi
                  </button>
                  <ConfermaDistruttiva
                    attributi={{ "aria-label": `Togli ${m.descrizione}` }}
                    etichetta="Togli"
                    etichettaConferma="Sì, togli"
                    domanda={`Tolgo «${m.descrizione}» dal materiale ritirato? Il promemoria torna fra le aperte.`}
                    disabilitato={occupato}
                    onConferma={() => onTogli(m.id)}
                  />
                  {correggo === m.id && (
                    <div className="w-full">
                      <ModuloMateriale
                        promemoria={{ id: m.da_sistemare_id }}
                        iniziale={m}
                        voci={voci}
                        occupato={occupato}
                        onAnnulla={() => setCorreggo(null)}
                        onSalva={async (dati) => {
                          await onSalva(dati);
                          setCorreggo(null);
                        }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
