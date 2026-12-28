// Da dove viene una dose (schede ricetta, passo 4a, 28/12/2026). «Da provare»
// è a parte: una dose può essere proposta E ancora da provare.
export const ORIGINI_DOSE = [
  { value: "originale", label: "Originale" },
  { value: "convertito", label: "Convertito" },
  { value: "proposto", label: "Proposto" },
];

export const segniDose = (r) =>
  [ORIGINI_DOSE.find((o) => o.value === r?.dose_origine)?.label, r?.da_provare ? "Da provare" : null]
    .filter(Boolean)
    .join(" · ");
