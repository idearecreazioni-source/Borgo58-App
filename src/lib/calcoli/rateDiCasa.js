// LE BOLLETTE A RATE DI CASA (29/12/2026): come si dividono e quando scadono.

const due = (n) => String(n).padStart(2, "0");

/** La stessa data `mesi` dopo; se il mese è più corto, il suo ultimo giorno. */
export function meseDopo(data, mesi) {
  const [a, m, g] = data.split("-").map(Number);
  const primo = new Date(Date.UTC(a, m - 1 + mesi, 1));
  const ultimo = new Date(Date.UTC(primo.getUTCFullYear(), primo.getUTCMonth() + 1, 0)).getUTCDate();
  return `${primo.getUTCFullYear()}-${due(primo.getUTCMonth() + 1)}-${due(Math.min(g, ultimo))}`;
}

/** Il totale in `quante` rate mensili; i centesimi che avanzano vanno sull'ultima. */
export function dividiInRate({ nome, totale, quante, prima }) {
  const tutto = Math.round(totale * 100);
  const una = Math.floor(tutto / quante);
  return Array.from({ length: quante }, (_, i) => ({
    descrizione: `${nome.trim()} · rata ${i + 1} di ${quante}`,
    importo: (i === quante - 1 ? tutto - una * (quante - 1) : una) / 100,
    scadeIl: meseDopo(prima, i),
  }));
}

export function quandoScade(scadeIl, oggi) {
  const giorni = Math.round((Date.parse(scadeIl) - Date.parse(oggi)) / 86400000);
  if (giorni === 0) return "scade oggi";
  if (giorni === 1) return "scade domani";
  if (giorni === -1) return "in ritardo di un giorno";
  return giorni > 0 ? `tra ${giorni} giorni` : `in ritardo di ${-giorni} giorni`;
}
