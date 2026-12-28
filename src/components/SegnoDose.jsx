import { useState } from "react";
import CampoAutosalvato from "./CampoAutosalvato";
import { ORIGINI_DOSE, segniDose } from "../lib/calcoli/segnoDose";

/** Il segno della dose come si legge; non disegna niente se non c'è. */
export function SegniDose({ riga }) {
  const segni = segniDose(riga);
  const originale = riga?.dose_originale?.trim();
  if (!segni && !originale) return null;
  return (
    <span className="block testo-sala text-b58-charcoal-soft">
      {segni && <span className="font-medium text-b58-ambra-dark-testo">{segni}</span>}
      {segni && originale ? " · " : ""}
      {originale && `in origine: ${originale}`}
    </span>
  );
}

/** Le tre caselle, chiuse finché non si tocca il bottone: la scheda resta pulita. */
export function CampiDose({ riga, nome, onSalva }) {
  const [aperto, setAperto] = useState(false);
  const segni = segniDose(riga);
  const campo = "tocco-bottone rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";
  return (
    <div className="basis-full">
      <button
        type="button"
        aria-expanded={aperto}
        aria-label={`Segno della dose di ${nome}${segni ? `: ${segni}` : ""}`}
        onClick={() => setAperto((a) => !a)}
        className="tocco-testo testo-sala text-b58-charcoal-soft underline decoration-b58-charcoal/20"
      >
        {segni || "Segno della dose"}
      </button>
      {aperto && (
        <div className="mt-1 flex flex-wrap gap-2">
          <select
            aria-label={`Da dove viene la dose di ${nome}`}
            value={riga.dose_origine ?? ""}
            onChange={(e) => onSalva({ dose_origine: e.target.value || null })}
            className={campo}
          >
            <option value="">— non detto —</option>
            {ORIGINI_DOSE.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={Boolean(riga.da_provare)}
            onClick={() => onSalva({ da_provare: !riga.da_provare })}
            className={`${campo} ${riga.da_provare ? "border-b58-terracotta font-medium" : ""}`}
          >
            {riga.da_provare ? "✓ Da provare" : "Da provare"}
          </button>
          <CampoAutosalvato
            value={riga.dose_originale ?? ""}
            etichetta={`Dose originale di ${nome}`}
            placeholder="dose originale, es. 2 cucchiai"
            className={`${campo} basis-full`}
            onSave={(t) => onSalva({ dose_originale: String(t).trim().slice(0, 200) || null })}
          />
        </div>
      )}
    </div>
  );
}
