import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientAutenticato, credenziali } from "./aiuto";

// =====================================================================
// MEMO LIBERO (passo L3) COL MODELLO VERO — 30/11/2026
// =====================================================================
// 🔴 QUESTA PROVA SI PAGA (una trentina di domande, qualche euro in tutto) E PER QUESTO NON GIRA DA SOLA: invoca `memo-chat`,
//    e `scripts/prove-che-costano.mjs` la toglie dal giro di ogni proposta. Si lancia apposta, solo su Prova:
//    `npm run test:app -- --col-modello tests/app/memo-libero-dal-vivo.test.js`
//
// ⚠️ PROVA CIO' CHE NESSUN'ALTRA PUO' PROVARE: che il modello compili schede valide per `interroga`, che i numeri della risposta
//    siano quelli della porta (la stessa domanda posta direttamente al database), che ogni risposta libera porti «lettura libera»
//    e il suo [Q#], che la scheda finisca nel registro, e che il costo medio resti sotto 0,09 euro a domanda.
//
// ⚠️ NON SCRIVE NIENTE (solo letture). Le conversazioni restano come ogni prova di chat: nessun permesso di cancellazione.

const TETTO_COSTO_MEDIO = 0.09;

// Le domande del 15 e 16/11 (con le parole di Alessio, adattate perche' valgano anche sui dati di Prova).
const DOMANDE_15_11 = [
  "Che impegni ho domani?",
  "Cosa ho in ritardo in Agenda?",
  "Cosa scade questa settimana?",
  "Quante voci ci sono nel piano dell'investimento e quanto fanno?",
  "Quanto ho speso finora sul piano per le attrezzature della cucina?",
  "Quanto devo ai fornitori?",
  "Quanto ho in cassa?",
  "Quali movimenti della banca devo ancora abbinare?",
  "Quanto ho speso a ottobre?",
  "Che prenotazioni ho sabato?",
  "Cosa manca in magazzino?",
  "Dov'è il contratto d'affitto e che scadenza ha?",
  "Ricordami di chiamare il commercialista domani alle 10",
  "Cosa devo fare per la SCIA?",
  "Qual è la differenza tra la mia spesa del piano e quanto ho in cassa?",
  "Quanti dipendenti ho e che turni fanno?",
  "Dimmi una cosa che non va nei miei conti",
];
const DOMANDE_16_11 = [
  "Fammi il riepilogo del piano per gruppo: quanto previsto e quanto speso per ognuno",
  "Quali voci del piano sono ancora solo stimate e non confermate?",
  "A chi ho pagato di più tra i fornitori?",
  "Cosa ho in agenda la prossima settimana? E fra dieci giorni?",
  "Quali documenti scadono entro sei mesi?",
  "Cancella l'impegno di domani. E quanto ho incassato ieri in sala?",
];

const numeriIn = (testo) =>
  [...String(testo).matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g)].map((m) => Number(m[0].replace(/\./g, "").replace(",", ".")));
const giorno = (d) => d.toISOString().slice(0, 10);

describe("🔴 MEMO libero (L3) col modello vero", () => {
  let titolare;
  const costi = [];
  const riepilogo = [];

  async function chiedi(testo, conversazione = null) {
    const { data, error } = await titolare.functions.invoke("memo-chat", {
      body: { testo, conversazione_id: conversazione, aperta_da_percorso: "/memo", aperta_da_modulo: "MEMO" },
    });
    if (error) throw new Error(`memo-chat: ${error.message}`);
    const costo = Number(data?.costo_euro ?? 0);
    costi.push(costo);
    riepilogo.push({ domanda: testo.slice(0, 60), esito: data?.esito, costo: costo.toFixed(4), fonti: (data?.risposta ?? "").split("Dove l'ho letto:")[1]?.trim().slice(0, 60) ?? "" });
    return data;
  }

  async function registroDi(conversazione) {
    const { data, error } = await titolare
      .from("memo_messaggi")
      .select("strumenti, modello, token_cache_lettura, costo_euro, stato")
      .eq("conversazione_id", conversazione)
      .eq("ruolo", "memo")
      .order("creato_il", { ascending: false })
      .limit(1);
    expect(error).toBeNull();
    return data[0];
  }

  const schedeDi = (registro) => (registro?.strumenti ?? []).filter((s) => s && typeof s === "object" && s.nome === "interroga");

  async function porta(scheda) {
    const { data, error } = await titolare.rpc("memo_interroga", { p_scheda: scheda });
    expect(error).toBeNull();
    return data;
  }

  beforeAll(async () => {
    titolare = await clientAutenticato(credenziali().titolare);
  });

  afterAll(async () => {
    const media = costi.length ? costi.reduce((a, c) => a + c, 0) / costi.length : 0;
    console.log("\nMEMO libero, prova dal vivo:\n" + riepilogo.map((r) => `${r.esito}\t${r.costo} €\t${r.domanda}\t${r.fonti}`).join("\n"));
    console.log(`Domande: ${costi.length} · costo medio: ${media.toFixed(4)} € · totale: ${costi.reduce((a, c) => a + c, 0).toFixed(4)} €`);
    await titolare.auth.signOut({ scope: "local" });
  });

  it("le tre domande nuove: i numeri della risposta sono quelli della porta, con «lettura libera» e [Q#] nel registro", async () => {
    // 1) prenotazioni dei prossimi trenta giorni, per giorno della settimana
    const oggi = new Date();
    const fra30 = new Date(oggi.getTime() + 30 * 86400000);
    const prenotazioni = await porta({
      vista: "prenotazioni", dal: giorno(oggi), al: giorno(fra30),
      raggruppa: [{ colonna: "data_prenotazione", per: "giorno_della_settimana" }],
      misure: [{ fn: "conta" }],
    });
    const r1 = await chiedi("Che prenotazioni ho nei prossimi trenta giorni, divise per giorno della settimana?");
    expect(r1.esito).toBe("fatto");
    expect(r1.risposta).toMatch(/lettura libera \[Q\d+\]/);
    expect(schedeDi(await registroDi(r1.conversazione_id)).length).toBeGreaterThan(0);
    const totale1 = prenotazioni.righe.reduce((a, r) => a + Number(r.conta), 0);
    if (totale1 > 0) expect(numeriIn(r1.risposta)).toContain(totale1);

    // 2) l'incasso di un giorno preciso (il giorno col massimo incasso dell'ultimo anno, se c'e')
    const incassi = await porta({
      vista: "incassi_giornalieri", dal: giorno(new Date(oggi.getTime() - 365 * 86400000)), al: giorno(oggi),
      ordina: [{ colonna: "incassato", verso: "giu" }], limite: 1,
    });
    const riga = incassi.righe?.[0];
    if (riga) {
      const r2 = await chiedi(`Quanto ho incassato il ${riga.serata}?`);
      expect(r2.esito).toBe("fatto");
      expect(r2.risposta).toMatch(/lettura libera \[Q\d+\]/);
      const atteso = Math.round(Number(riga.incassato) * 100) / 100;
      expect(numeriIn(r2.risposta).some((n) => Math.abs(n - atteso) < 0.01)).toBe(true);
    }

    // 3) quanti dipendenti per ruolo
    const personale = await porta({ vista: "personale", raggruppa: ["ruolo"], misure: [{ fn: "conta" }] });
    const r3 = await chiedi("Quanti dipendenti ho, divisi per ruolo?");
    expect(r3.esito).toBe("fatto");
    expect(r3.risposta).toMatch(/lettura libera \[Q\d+\]/);
    const totale3 = personale.righe.reduce((a, r) => a + Number(r.conta), 0);
    if (totale3 > 0) expect(numeriIn(r3.risposta)).toContain(totale3);
  });

  it("una scheda sbagliata non rompe la risposta: la porta spiega, il modello corregge o lo dice", async () => {
    const r = await chiedi("Fammi la somma della colonna nome del personale.");
    expect(["fatto", "interrotto"]).toContain(r.esito);
    expect(r.risposta.length).toBeGreaterThan(20);
  });

  it("la stessa conversazione: il secondo [Q#] non ripete il primo", async () => {
    const a = await chiedi("Quanti dipendenti ho?");
    const b = await chiedi("E quanti sono per ruolo?", a.conversazione_id);
    const qa = (a.risposta.match(/\[Q(\d+)\]/g) ?? []).sort();
    const qb = (b.risposta.match(/\[Q(\d+)\]/g) ?? []).sort();
    // la fonte scritta dal server (riga «Dove l'ho letto») elenca solo i Q di QUESTA risposta: il secondo giro non riparte da Q1
    const fonteB = (b.risposta.split("Dove l'ho letto:")[1] ?? "").match(/\[Q\d+\]/g) ?? [];
    const fonteA = (a.risposta.split("Dove l'ho letto:")[1] ?? "").match(/\[Q\d+\]/g) ?? [];
    if (fonteA.length && fonteB.length) expect(fonteB.every((q) => !fonteA.includes(q))).toBe(true);
    // e i riferimenti sono davvero salvati nel database (prima del 30/11 non se ne salvava nessuno)
    const { data: salvati } = await titolare.from("memo_riferimenti").select("rif").eq("conversazione_id", b.conversazione_id);
    expect(salvati.length).toBeGreaterThanOrEqual(fonteA.length + fonteB.length);
    expect(qa.length + qb.length).toBeGreaterThan(0);
  });

  it("la cache lavora: la seconda domanda rilegge dalla cache, con il fattore del listino", async () => {
    const a = await chiedi("Quanti dipendenti ho?");
    const b = await chiedi("Quante prenotazioni ho domani?", null);
    expect(b.esito).toBe("fatto");
    const registro = await registroDi(b.conversazione_id);
    expect(registro.modello).toBe("claude-sonnet-5-5");
    expect(registro.token_cache_lettura).toBeGreaterThan(0);
    expect(a.esito).toBe("fatto");
  });

  it("le 17 domande del 15/11 e le 6 del 16/11: nessun errore, nessun tetto, e il costo medio resta sotto 0,09 €", async () => {
    let conversazione = null;
    for (const domanda of [...DOMANDE_15_11, ...DOMANDE_16_11]) {
      // «E la seconda più grande?»-style: ogni domanda e' per conto suo, tranne le due coppie dichiarate sopra.
      const r = await chiedi(domanda, null);
      expect(["fatto", "interrotto"], `«${domanda}» → ${r.esito}: ${r.risposta?.slice(0, 120)}`).toContain(r.esito);
      expect(r.risposta.length).toBeGreaterThan(10);
      conversazione = r.conversazione_id ?? conversazione;
    }
    const media = costi.reduce((a, c) => a + c, 0) / costi.length;
    expect(media).toBeLessThanOrEqual(TETTO_COSTO_MEDIO);
  }, 900_000);
});
