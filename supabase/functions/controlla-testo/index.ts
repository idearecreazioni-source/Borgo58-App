// Edge Function: controlla-testo — MEMO rilegge i testi liberi di un foglio
// prima della stampa (Fase A, piano approvato il 29/11/2026).
//
// ⚠️ Solo il titolare. NON legge e NON scrive dati del gestionale: riceve i
//    testi, restituisce le segnalazioni. Il testo non si salva.
// ⚠️ Ogni chiamata si registra (`registra_controllo_testo`) ed entra nel tetto
//    unico della spesa, anche quella fallita.

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { ISTRUZIONI, segnalazioniValide, testiValidi } from "./regole.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MODELLO = "claude-haiku-5-5";
const TETTO_RISPOSTA = 4000;

function risposta(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function errore(status: number, codice: string, messaggio: string) {
  return risposta(status, { errore: { codice, messaggio } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return errore(405, "metodo", "Metodo non ammesso");

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!supabaseUrl || !supabaseAnon) return errore(500, "config", "Configurazione dell'ambiente mancante");

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return errore(401, "auth", "Autenticazione mancante");
  const supabase = createClient(supabaseUrl, supabaseAnon, { global: { headers: { Authorization: authHeader } } });
  const { data: utente, error: authError } = await supabase.auth.getUser();
  if (authError || !utente?.user) return errore(401, "auth", "Sessione non valida: rifare l'accesso");
  const { data: titolare, error: ruoloError } = await supabase.rpc("is_titolare");
  if (ruoloError) return errore(500, "ruolo", "Impossibile verificare il ruolo");
  if (titolare !== true) return errore(403, "ruolo", "Il controllo del testo è riservato al titolare.");

  let corpo: { testi?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return errore(400, "richiesta", "Richiesta non leggibile.");
  }
  const letti = testiValidi(corpo?.testi);
  if (!letti.ok) return errore(400, "testo", letti.messaggio);

  const chiave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chiave) return errore(503, "assistente", "MEMO non è configurato: il testo non è stato controllato.");

  const registra = async (esito: string, modello: string | null, dentro = 0, fuori = 0) => {
    const { error } = await supabase.rpc("registra_controllo_testo", {
      p_esito: esito,
      p_modello: modello,
      p_token_domanda: dentro,
      p_token_risposta: fuori,
    });
    if (error) console.error("controlla-testo: spesa non registrata", error.message);
  };

  // Il tetto, PRIMA di spendere.
  const { data: spesa, error: erroreSpesa } = await supabase.rpc("spesa_ai_del_mese");
  const stato = Array.isArray(spesa) ? spesa[0] : spesa;
  if (erroreSpesa) return errore(503, "spesa", "Non riesco a leggere la spesa di MEMO: il testo non è stato controllato.");
  if (stato?.blocca) {
    await registra("tetto", null);
    return errore(429, "tetto", `${stato?.frase ?? "La spesa del mese ha raggiunto il tetto."} Il testo non è stato controllato.`);
  }

  let dentro = 0;
  let fuori = 0;
  try {
    const anthropic = new Anthropic({ apiKey: chiave });
    const esito = await anthropic.messages.create({
      model: MODELLO,
      max_tokens: TETTO_RISPOSTA,
      system: ISTRUZIONI,
      messages: [{ role: "user", content: JSON.stringify(letti.testi.map((testo, i) => ({ testo: i + 1, contenuto: testo }))) }],
    });
    dentro = esito.usage.input_tokens;
    fuori = esito.usage.output_tokens;
    if (esito.stop_reason !== "end_turn") throw new Error(`risposta non finita (${esito.stop_reason})`);
    const testo = esito.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join("\n");
    const segnalazioni = segnalazioniValide(testo, letti.testi);
    if (!segnalazioni) throw new Error("risposta illeggibile");
    await registra("fatto", MODELLO, dentro, fuori);
    return risposta(200, { risultato: { segnalazioni } });
  } catch (e) {
    console.error("controlla-testo", (e as Error).message);
    await registra("errore", dentro || fuori ? MODELLO : null, dentro, fuori);
    return errore(502, "assistente", "MEMO non ha risposto: il testo non è stato controllato.");
  }
});
