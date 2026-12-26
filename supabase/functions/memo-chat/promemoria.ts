// Il gesto C1 della chat di MEMO: PROPORRE un promemoria in Agenda.
// MEMO non scrive niente: compila la scheda, la mostra ad Alessio e aspetta il suo «Sì».
// Le regole qui sotto sono pure e si provano senza rete (tests/unita/memo-propone-promemoria.test.js).

export type PropostaPromemoria = { tipo: "promemoria"; titolo: string; data: string; ora: string | null };

export const TITOLO_MASSIMO = 120;
// Oltre due anni da oggi non è un promemoria ma un errore di data.
const GIORNI_MASSIMI = 731;
// Niente caratteri di controllo né di formato (direzione del testo, spazi a larghezza zero): nascondono cosa c'è scritto davvero.
const INVISIBILI = /[\p{Cc}\p{Cf}]/gu;

const dataVera = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

/**
 * Del modello non ci si fida: titolo non vuoto, data vera e non passata, ora (se c'è) fra 00:00 e 23:59.
 * Se qualcosa non torna si rifiuta e il modello lo dice ad Alessio invece di inventare.
 */
export function validaPromemoria(
  input: { titolo?: unknown; data?: unknown; ora?: unknown } | null | undefined,
  oggiIso: string,
): { ok: true; proposta: PropostaPromemoria } | { ok: false; motivo: string } {
  const titolo = typeof input?.titolo === "string" ? input.titolo.replace(INVISIBILI, " ").replace(/\s+/g, " ").trim() : "";
  if (!titolo) return { ok: false, motivo: "Manca il titolo del promemoria: chiedilo ad Alessio." };
  if (titolo.length > TITOLO_MASSIMO) return { ok: false, motivo: "Il titolo è troppo lungo: accorcialo." };
  const data = typeof input?.data === "string" ? input.data : "";
  if (!dataVera(data)) return { ok: false, motivo: "Manca una data valida (AAAA-MM-GG): chiedila ad Alessio." };
  if (data < oggiIso) return { ok: false, motivo: "Quella data è già passata: chiedi ad Alessio quale giorno intende." };
  const limite = new Date(`${oggiIso}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + GIORNI_MASSIMI);
  if (data > limite.toISOString().slice(0, 10)) {
    return { ok: false, motivo: "Quella data è troppo lontana (oltre due anni): chiedi ad Alessio quale giorno intende." };
  }
  let ora: string | null = null;
  if (input?.ora !== undefined && input?.ora !== null && input?.ora !== "") {
    if (typeof input.ora !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.ora)) {
      return { ok: false, motivo: "L'ora non è valida (HH:MM): chiedila ad Alessio." };
    }
    ora = input.ora;
  }
  return { ok: true, proposta: { tipo: "promemoria", titolo, data, ora } };
}

export const strumentoPropostaPromemoria = {
  name: "proponi_promemoria",
  description:
    "Prepara la SCHEDA di un promemoria per l'Agenda e la mostra ad Alessio con i pulsanti Sì e No. NON scrive niente: l'impegno nasce solo se Alessio preme Sì. Usalo quando chiede di ricordargli qualcosa. Calcola la data dalla data di OGGI e scrivila AAAA-MM-GG. Dopo averlo usato di' solo che hai preparato la scheda e aspetti il suo Sì: mai che è fatto.",
  input_schema: {
    type: "object",
    properties: {
      titolo: { type: "string", maxLength: TITOLO_MASSIMO },
      data: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      ora: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$", description: "Facoltativa, HH:MM." },
    },
    required: ["titolo", "data"],
    additionalProperties: false,
  },
};

// «Mettilo in Da sistemare»: stessa regola del promemoria. MEMO prepara la scheda, scrive solo il «Sì» di Alessio.
export type PropostaDaSistemare = { tipo: "da_sistemare"; testo: string };

export const TESTO_DA_SISTEMARE_MASSIMO = 500;

export function validaDaSistemare(
  input: { testo?: unknown } | null | undefined,
): { ok: true; proposta: PropostaDaSistemare } | { ok: false; motivo: string } {
  const testo = typeof input?.testo === "string" ? input.testo.replace(INVISIBILI, " ").replace(/\s+/g, " ").trim() : "";
  if (!testo) return { ok: false, motivo: "Manca cosa scrivere in «Da sistemare»: chiedilo ad Alessio." };
  if (testo.length > TESTO_DA_SISTEMARE_MASSIMO) return { ok: false, motivo: "Il testo è troppo lungo: accorcialo." };
  return { ok: true, proposta: { tipo: "da_sistemare", testo } };
}

export const strumentoPropostaDaSistemare = {
  name: "proponi_da_sistemare",
  description:
    "Prepara la SCHEDA di una riga per «Da sistemare» (cose prese al volo da sistemare più avanti) e la mostra ad Alessio con Sì e No. NON scrive niente. Usalo quando chiede di metterlo o segnarlo «in Da sistemare» o «tra le cose da sistemare». Nel testo metti le SUE parole, con nomi e cifre che ha detto lui, senza aggiungerne. Se invece vuole essere ricordato in un giorno, usa proponi_promemoria.",
  input_schema: {
    type: "object",
    properties: { testo: { type: "string", maxLength: TESTO_DA_SISTEMARE_MASSIMO } },
    required: ["testo"],
    additionalProperties: false,
  },
};
