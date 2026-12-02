import { nomeDellaPartenza } from "./ritornoMemo";

// Il contesto serve alla chat, non alla voce: la voce continua a interpretare
// una frase nello stesso modo da qualunque schermata.
export function contestoDellaChat(location, moduli = []) {
  const percorso = String(location?.pathname ?? "/");
  const nome = nomeDellaPartenza(percorso, moduli);
  return {
    aperta_da_percorso: percorso,
    aperta_da_modulo: nome ?? "Schermata attuale",
  };
}

// I riferimenti sono l'unica forma che il pannello mostra: la funzione puo'
// restituire anche il nome tecnico della tabella per il proprio storico, ma
// quello non e' un'informazione utile a chi legge.
export function riferimentiBrevi(riferimenti) {
  return (riferimenti ?? [])
    .map((r) => String(r?.rif ?? "").replaceAll("[", "").replaceAll("]", "").trim())
    .filter((rif) => /^[PCFAMBRHIDELQ]\d+$/.test(rif));
}

// Più di otto riferimenti si scrivono per intervallo, come fa il server.
export function compattaRiferimenti(brevi) {
  if (brevi.length <= 8) return brevi.map((rif) => `[${rif}]`).join(", ");
  const per = new Map();
  for (const rif of brevi) {
    const m = /^([A-Z])(\d+)$/.exec(rif);
    if (m) per.set(m[1], [...(per.get(m[1]) ?? []), Number(m[2])]);
  }
  return [...per.entries()]
    .map(([lettera, numeri]) => `[${lettera}${Math.min(...numeri)}]–[${lettera}${Math.max(...numeri)}] (${numeri.length} righe)`)
    .join(", ");
}

export function partiDellaRisposta(testo, riferimenti = []) {
  let corpo = String(testo ?? "").trim();
  let dove = "";
  let controllalo = "";

  const fonte = /\n*Dove l'ho letto:\s*([^\n]+)\.?\s*$/i.exec(corpo);
  if (fonte) {
    dove = fonte[1].trim().replace(/\.$/, "");
    corpo = corpo.slice(0, fonte.index).trim();
  }

  const avviso = /\n*Controllalo:\s*([^\n]+)\s*$/i.exec(corpo);
  if (avviso) {
    controllalo = avviso[1].trim();
    corpo = corpo.slice(0, avviso.index).trim();
  }

  // Le voci della Scheda [S#] non sono righe del gestionale: arrivano solo nella riga scritta dal server, e restano.
  const scheda = /Scheda\s+(S\d+(?:,\s*S\d+)*)/i.exec(dove);
  const brevi = riferimentiBrevi(riferimenti);
  if (brevi.length) {
    // La lettura libera (Q) e' un conto compilato dal modello, non una pagina: resta separata dalle righe del gestionale.
    const fissi = brevi.filter((rif) => !rif.startsWith("Q"));
    const liberi = brevi.filter((rif) => rif.startsWith("Q"));
    dove = [fissi.length ? compattaRiferimenti(fissi) : "", liberi.length ? `lettura libera ${compattaRiferimenti(liberi)}` : ""].filter(Boolean).join("; ");
  }
  if (brevi.length && scheda) dove = `${dove}; Scheda ${scheda[1]}`;
  return { testo: corpo, dove, controllalo };
}

export function titoloDellaConversazione(conversazione) {
  const titolo = String(conversazione?.titolo ?? "").replace(/\s+/g, " ").trim();
  const primaDomanda = [...(conversazione?.memo_messaggi ?? [])]
    .filter((messaggio) => messaggio?.ruolo === "alessio")
    .sort((a, b) => String(a.creato_il ?? "").localeCompare(String(b.creato_il ?? "")))[0]?.testo;
  const sorgente = titolo || String(primaDomanda ?? "").replace(/\s+/g, " ").trim();
  if (!sorgente) return "Conversazione senza domanda";
  return sorgente.length > 72 ? `${sorgente.slice(0, 71).trimEnd()}…` : sorgente;
}

export function dataDellaConversazione(data) {
  const quando = new Date(data);
  if (Number.isNaN(quando.getTime())) return "data non disponibile";
  return new Intl.DateTimeFormat("it-IT", { dateStyle: "medium" }).format(quando);
}
