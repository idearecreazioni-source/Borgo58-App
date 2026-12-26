// «q.b.» — quanto basta (26/12/2026). Acceso, la riga si legge «q.b.» ovunque;
// la quantità diventa una stima facoltativa per il costo.
export default function TastoQb({ attivo, onCambia, nome }) {
  return (
    <button
      type="button"
      aria-pressed={attivo}
      aria-label={nome ? `Quanto basta per ${nome}` : "Quanto basta"}
      onClick={() => onCambia(!attivo)}
      className={`tocco-bottone shrink-0 rounded-lg border px-3 testo-sala ${
        attivo
          ? "border-transparent bg-b58-inverso text-b58-sul-colore"
          : "border-b58-charcoal/20 text-b58-charcoal-soft"
      }`}
    >
      q.b.
    </button>
  );
}
