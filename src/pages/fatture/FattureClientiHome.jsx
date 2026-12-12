// =====================================================================
// FATTURE AI CLIENTI — 13/11/2026, pezzo 2a di 5
// =====================================================================
// Piano approvato da Alessio il 13/11 (PIANO_fatture_emesse_13-11.md):
// work prepara la fattura e (dal pezzo 3) la spedisce dalla PEC allo SDI.
// Qui: l'elenco, la bozza con le righe e il totale in diretta, il cliente,
// i dati della società, e la bozza che parte dal conto di un tavolo.
//
// ⚠️ NIENTE «EMETTI» IN QUESTO PEZZO, apposta: senza la spedizione una
//    fattura numerata resterebbe ferma «da inviare» col numero consumato.
//    Il pulsante arriva col pezzo 3, insieme a «Manda allo SDI».
// ⚠️ I PREZZI SONO IVA INCLUSA di partenza, come sul conto del ristorante:
//    il totale della fattura è quello pagato, e l'IVA si scorpora
//    (totaliFattura con prezziIvati, uguale a totali_fattura() nel database).

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ALIQUOTE_IVA_FATTURA,
  MODALITA_PAGAMENTO_FATTURA,
  NATURE_IVA,
  SOCIO_UNICO,
  STATI_FATTURA_EMESSA,
  formatDate,
  formatEUR,
  labelFor,
  oggiLocale,
} from "../../lib/constants";
import {
  eliminaBozzaFattura,
  listClientiFattura,
  listFattureEmesse,
  salvaBozzaFattura,
  salvaClienteFattura,
  annullaIncassoFattura,
  incassaFatturaAMano,
  sbloccaInvioFattura,
  spedisciFattura,
  provaLaPec,
  listCaparrePerFattura,
  scegliCaparraFattura,
} from "../../lib/api/fattureEmesse";
import { NON_LETTO, nonLetto } from "../../lib/calcoli/letture";
import { getEntities, salvaDatiSocieta } from "../../lib/api/entities";
import { contiConFatturaDaEmettere, getOrder, getServiceSettings, incassoConto } from "../../lib/api/orders";
import {
  datiSocietaMancanti,
  nomeCliente,
  numeroFattura,
  righeDalConto,
  totaliFattura,
  xmlFattura,
} from "../../lib/calcoli/fattureEmesse";
import Didascalia from "../../components/Didascalia";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import { ErroreDelGesto } from "../../components/HoPagatoIo";

const inputClass =
  "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
const labelClass = "block testo-sala text-b58-charcoal-soft mb-1";
const bottonePrimario =
  "tocco-bottone rounded-lg bg-b58-azione text-b58-sul-colore testo-sala px-4 disabled:opacity-60";
const bottoneSecondario =
  "tocco-bottone rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark transition-colors text-b58-charcoal testo-sala px-4 disabled:opacity-60";
const card = "rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6";

/** «27,50» o «27.50» → 27.5; vuoto → NaN (una riga senza prezzo non è una cifra). */
function cifra(v) {
  const s = String(v ?? "").trim().replace(/\s/g, "");
  if (s === "") return NaN;
  // «1.234,50»: i punti sono migliaia quando c'è anche la virgola; e
  // «10.000» (gruppi di tre cifre, senza virgola) è diecimila, non dieci.
  if (s.includes(",")) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
  return Number(s);
}

/** Una cifra salvata, scritta come la scrive Alessio: 27.5 → «27,50», quantità 1.5 → «1,5». */
function scrittaPerCampo(n, { prezzo = false } = {}) {
  const x = Number(n);
  if (n === "" || n == null || Number.isNaN(x)) return n ?? "";
  return (prezzo ? x.toFixed(2) : String(x)).replace(".", ",");
}

const RIGA_VUOTA = { descrizione: "", quantita: 1, prezzo_unitario: "", aliquota_iva: 10, natura: "" };
const CLIENTE_VUOTO = {
  denominazione: "",
  nome: "",
  cognome: "",
  partita_iva: "",
  codice_fiscale: "",
  indirizzo: "",
  cap: "",
  comune: "",
  provincia: "",
  codice_destinatario: "",
  pec: "",
};

// ---------------------------------------------------------------------
// I DATI DELLA SOCIETÀ
// ---------------------------------------------------------------------
function DatiSocieta({ societa, onSalvata }) {
  const mancano = datiSocietaMancanti(societa);
  const [aperta, setAperta] = useState(mancano.length > 0);
  const [dati, setDati] = useState(() => ({ ...societa }));
  const [salvo, setSalvo] = useState(false);
  const [errore, setErrore] = useState("");
  const [fatto, setFatto] = useState(false);

  const campo = (k, etichetta, extra = {}) => (
    <div className={extra.largo ? "cella-larga" : ""}>
      <label className={labelClass} htmlFor={`societa-${k}`}>{etichetta}</label>
      <input
        id={`societa-${k}`}
        value={dati[k] ?? ""}
        onChange={(e) => setDati((d) => ({ ...d, [k]: extra.maiuscolo ? e.target.value.toUpperCase() : e.target.value }))}
        className={inputClass}
        placeholder={extra.esempio}
        inputMode={extra.numeri ? "numeric" : undefined}
      />
    </div>
  );

  async function salva() {
    setSalvo(true);
    setErrore("");
    setFatto(false);
    try {
      const scritto = dati.capitale_sociale;
      const capitale = scritto == null || String(scritto).trim() === "" ? null : cifra(scritto);
      if (Number.isNaN(capitale)) throw new Error("Il capitale sociale va scritto in cifre (per esempio 1.000,00).");
      await salvaDatiSocieta(societa.id, { ...dati, capitale_sociale: capitale });
      setFatto(true);
      await onSalvata();
    } catch (e) {
      setErrore(e.message);
    } finally {
      setSalvo(false);
    }
  }

  return (
    <section className={card} data-prova="dati-societa">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display testo-sala-grande text-b58-charcoal">I dati di Borgo 58 in fattura</h2>
        <button type="button" onClick={() => setAperta((a) => !a)} className={bottoneSecondario} aria-expanded={aperta}>
          {aperta ? "Chiudi" : "Apri"}
        </button>
      </div>
      {mancano.length > 0 ? (
        <p className="testo-sala text-b58-charcoal mt-2" role="status">
          Per fare una fattura mancano: {mancano.join(", ")}.
        </p>
      ) : (
        <p className="testo-sala text-b58-charcoal-soft mt-2">Completi: si può fare la fattura.</p>
      )}
      {aperta && (
        <div className="mt-4">
          <div className="riga-campi">
            {campo("legal_name", "Ragione sociale", { largo: true, esempio: "Borgo 58 S.r.l.s." })}
            {campo("vat_number", "Partita IVA", { esempio: "11 cifre", numeri: true })}
            {campo("tax_code", "Codice fiscale (se diverso)", { maiuscolo: true })}
          </div>
          <div className="riga-campi mt-3">
            {campo("sede_indirizzo", "Indirizzo della sede", { largo: true, esempio: "Via …, numero" })}
            {campo("sede_cap", "CAP", { numeri: true })}
            {campo("sede_comune", "Comune")}
            {campo("sede_provincia", "Provincia", { maiuscolo: true, esempio: "SA" })}
          </div>
          <div className="riga-campi mt-3">
            {campo("rea_ufficio", "REA: ufficio", { maiuscolo: true, esempio: "SA" })}
            {campo("rea_numero", "REA: numero")}
            {campo("capitale_sociale", "Capitale sociale (€)", { numeri: true })}
            <div>
              <label className={labelClass} htmlFor="societa-socio_unico">Soci</label>
              <select
                id="societa-socio_unico"
                value={dati.socio_unico ?? ""}
                onChange={(e) => setDati((d) => ({ ...d, socio_unico: e.target.value }))}
                className={inputClass}
              >
                <option value="">non indicato</option>
                {SOCIO_UNICO.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="riga-campi mt-3">
            {campo("pec", "PEC della società", { largo: true, esempio: "nome@pec.it" })}
            {campo("iban", "IBAN (per il bonifico)", { largo: true, maiuscolo: true })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={salva} disabled={salvo} className={bottonePrimario}>
              {salvo ? "Salvo…" : "Salva i dati"}
            </button>
            {fatto && <span className="testo-sala text-b58-charcoal-soft" role="status">Salvati.</span>}
          </div>
          <ErroreDelGesto messaggio={errore} className="mt-2" />
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
// IL CLIENTE NUOVO
// ---------------------------------------------------------------------
function ClienteNuovo({ onSalvato, onAnnulla }) {
  const [c, setC] = useState(CLIENTE_VUOTO);
  const [salvo, setSalvo] = useState(false);
  const [errore, setErrore] = useState("");

  const campo = (k, etichetta, extra = {}) => (
    <div className={extra.largo ? "cella-larga" : ""}>
      <label className={labelClass} htmlFor={`cliente-${k}`}>{etichetta}</label>
      <input
        id={`cliente-${k}`}
        value={c[k]}
        onChange={(e) => setC((x) => ({ ...x, [k]: extra.maiuscolo ? e.target.value.toUpperCase() : e.target.value }))}
        className={inputClass}
        placeholder={extra.esempio}
      />
    </div>
  );

  async function salva() {
    setSalvo(true);
    setErrore("");
    try {
      const pulito = Object.fromEntries(
        Object.entries(c).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : v?.trim?.() ?? v])
      );
      const nuovo = await salvaClienteFattura(pulito);
      onSalvato(nuovo);
    } catch (e) {
      setErrore(e.message);
    } finally {
      setSalvo(false);
    }
  }

  return (
    <div className="rounded-xl bg-b58-campo ring-1 ring-b58-charcoal/10 p-4 mt-3" data-prova="cliente-nuovo">
      <p className="testo-sala text-b58-charcoal-soft mb-3">
        Una ditta: la ragione sociale. Una persona: nome e cognome. Poi la partita IVA oppure il codice fiscale.
      </p>
      <div className="riga-campi">
        {campo("denominazione", "Ragione sociale", { largo: true })}
        {campo("nome", "Nome")}
        {campo("cognome", "Cognome")}
      </div>
      <div className="riga-campi mt-3">
        {campo("partita_iva", "Partita IVA", { esempio: "11 cifre" })}
        {campo("codice_fiscale", "Codice fiscale", { maiuscolo: true })}
      </div>
      <div className="riga-campi mt-3">
        {campo("indirizzo", "Indirizzo", { largo: true })}
        {campo("cap", "CAP")}
        {campo("comune", "Comune")}
        {campo("provincia", "Provincia", { maiuscolo: true, esempio: "SA" })}
      </div>
      <div className="riga-campi mt-3">
        {campo("codice_destinatario", "Codice destinatario", { maiuscolo: true, esempio: "7 caratteri" })}
        {campo("pec", "oppure la sua PEC", { largo: true })}
      </div>
      <p className="testo-sala text-b58-charcoal-soft mt-2">
        Se il cliente non sa né il codice né la PEC, lascia vuoto: la fattura la trova nel suo cassetto fiscale.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" onClick={salva} disabled={salvo} className={bottonePrimario}>
          {salvo ? "Salvo…" : "Salva il cliente"}
        </button>
        <button type="button" onClick={onAnnulla} className={bottoneSecondario}>Lascia perdere</button>
      </div>
      <ErroreDelGesto messaggio={errore} className="mt-2" />
    </div>
  );
}

// ---------------------------------------------------------------------
// LA BOZZA
// ---------------------------------------------------------------------
function Bozza({ fattura, clienti, societa, onClienteNuovo, onSalvata, onChiudi, onPartita, onNonPartita, totaleAtteso }) {
  const [testata, setTestata] = useState(() => ({
    cliente_id: fattura?.cliente_id ?? "",
    data: fattura?.data ?? oggiLocale(),
    modalita_pagamento: fattura?.modalita_pagamento ?? "MP05",
    causale: fattura?.causale ?? "",
    prezzi_ivati: fattura?.prezzi_ivati ?? true,
    order_id: fattura?.order_id ?? null,
    preventivo_id: fattura?.preventivo_id ?? null,
    caparra_movimento_id: fattura?.caparra_movimento_id ?? null,
  }));
  // Le caparre ancora libere: una fattura senza tavolo può scalarne una, e
  // l'incasso sarà il totale meno quella (10/12/2026).
  const [caparre, setCaparre] = useState([]);
  const [erroreCaparre, setErroreCaparre] = useState("");
  const senzaTavolo = !(fattura?.order_id);
  const giaIncassata = (fattura?.incasso ?? []).length > 0;
  useEffect(() => {
    if (!senzaTavolo) return undefined;
    let vivo = true;
    listCaparrePerFattura(fattura?.id)
      .then((c) => vivo && setCaparre(c))
      .catch((e) => vivo && setErroreCaparre(e.message));
    return () => {
      vivo = false;
    };
  }, [fattura?.id, senzaTavolo]);
  const caparraScelta = caparre.find((c) => c.movimento_id === testata.caparra_movimento_id);
  const [righe, setRighe] = useState(() =>
    fattura?.righe?.length
      ? [...fattura.righe]
          .sort((a, b) => a.posizione - b.posizione)
          .map((r) => ({
            ...r,
            quantita: scrittaPerCampo(r.quantita),
            prezzo_unitario: scrittaPerCampo(r.prezzo_unitario, { prezzo: true }),
            natura: r.natura ?? "",
          }))
      : [{ ...RIGA_VUOTA }]
  );
  const [nuovoCliente, setNuovoCliente] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [errore, setErrore] = useState("");
  // L'esito dell'ultimo «Scarica il file di prova», legato a righe e testata
  // di quel momento: se cambi qualcosa dopo, l'esito vecchio sparisce.
  const [esitoFile, setEsitoFile] = useState(null); // null | { righe, testata, problemi: string[] }
  const problemiFile =
    esitoFile && esitoFile.righe === righe && esitoFile.testata === testata ? esitoFile.problemi : null;
  const setProblemiFile = (problemi) => setEsitoFile({ righe, testata, problemi });

  const uscita = fattura?.numero != null;
  // ⚠️ La virgola è il decimale di Alessio («27,50»): senza questa
  //    conversione il totale in diretta saltava la riga in silenzio.
  const totali = useMemo(
    () =>
      totaliFattura(
        righe
          .map((r) => ({
            ...r,
            quantita: cifra(r.quantita),
            prezzo_unitario: cifra(r.prezzo_unitario),
          }))
          .filter((r) => !Number.isNaN(r.prezzo_unitario) && !Number.isNaN(r.quantita)),
        { prezziIvati: testata.prezzi_ivati }
      ),
    [righe, testata.prezzi_ivati]
  );

  const cambiaRiga = (i, k, v) =>
    setRighe((rr) =>
      rr.map((r, j) => {
        if (j !== i) return r;
        const n = { ...r, [k]: v };
        if (k === "aliquota_iva" && Number(v) !== 0) n.natura = "";
        return n;
      })
    );

  async function salva() {
    setSalvo(true);
    setErrore("");
    try {
      const pulite = righe.map((r) => ({
        descrizione: r.descrizione,
        quantita: cifra(r.quantita),
        prezzo_unitario: cifra(r.prezzo_unitario),
        aliquota_iva: Number(r.aliquota_iva),
        natura: Number(r.aliquota_iva) === 0 ? r.natura || null : null,
      }));
      if (pulite.some((r) => Number.isNaN(r.prezzo_unitario) || Number.isNaN(r.quantita))) {
        throw new Error("Una riga ha il prezzo o la quantità che non sono cifre.");
      }
      const id = await salvaBozzaFattura(fattura?.id ?? null, testata, pulite);
      try {
        if (senzaTavolo) await scegliCaparraFattura(id, testata.caparra_movimento_id);
      } catch (e) {
        // La bozza è salvata ma la caparra no: il modulo si chiude e la
        // frase resta in cima (si rimonterebbe e l'errore sparirebbe).
        await onNonPartita(`La bozza è salvata, ma la caparra no: ${e.message}`);
        return;
      }
      await onSalvata(id);
    } catch (e) {
      setErrore(e.message);
    } finally {
      setSalvo(false);
    }
  }

  // Il file di prova: lo stesso XML che partirà, fatto con quello che si
  // vede adesso sullo schermo, col numero «BOZZA» al posto di quello vero.
  // Serve a vedere PRIMA cosa manca (dati della società, del cliente, un
  // carattere che lo SdI non accetta) e a farlo guardare a Laura.
  function scaricaFileDiProva() {
    const righeFile = righe.map((r, i) => ({
      posizione: i + 1,
      descrizione: r.descrizione,
      quantita: cifra(r.quantita),
      prezzo_unitario: cifra(r.prezzo_unitario),
      aliquota_iva: Number(r.aliquota_iva),
      natura: Number(r.aliquota_iva) === 0 ? r.natura || null : null,
    }));
    if (righeFile.some((r) => Number.isNaN(r.prezzo_unitario) || Number.isNaN(r.quantita))) {
      setProblemiFile(["Una riga ha il prezzo o la quantità che non sono cifre."]);
      return;
    }
    const { xml, nomeFile, errori } = xmlFattura({
      societa,
      cliente: clienti.find((c) => c.id === testata.cliente_id) ?? null,
      fattura: { ...testata, numero: null, totale: null },
      righe: righeFile,
      progressivo: "BOZZA",
      numero: "BOZZA",
    });
    setProblemiFile(errori);
    if (!xml) return;
    const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeFile;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // EMETTI E MANDA (pezzo 3). Prima si salva quello che c'è sullo schermo
  // (così parte esattamente quello che si vede), poi la funzione numera e
  // spedisce. Un errore resta accanto al pulsante.
  async function emettiEManda() {
    setErrore("");
    if (senzaTavolo && erroreCaparre) {
      setErrore("Non ho letto le caparre: chiudi e riapri la pagina prima di mandare la fattura.");
      return;
    }
    try {
      const pulite = righe.map((r) => ({
        descrizione: r.descrizione,
        quantita: cifra(r.quantita),
        prezzo_unitario: cifra(r.prezzo_unitario),
        aliquota_iva: Number(r.aliquota_iva),
        natura: Number(r.aliquota_iva) === 0 ? r.natura || null : null,
      }));
      if (pulite.some((r) => Number.isNaN(r.prezzo_unitario) || Number.isNaN(r.quantita))) {
        throw new Error("Una riga ha il prezzo o la quantità che non sono cifre.");
      }
      const id = await salvaBozzaFattura(fattura?.id ?? null, testata, pulite);
      let esito;
      try {
        // Prima la caparra: se il database la rifiuta, la fattura non parte.
        if (senzaTavolo) await scegliCaparraFattura(id, testata.caparra_movimento_id);
        esito = await spedisciFattura(id);
      } catch (e) {
        // ⚠️ Salvata (e forse già numerata): la bozza sullo schermo non è più
        //    quella vera. Si chiude, la lista si rilegge e l'errore resta in
        //    cima — sennò un secondo «Emetti e manda» creerebbe una bozza
        //    doppia (revisione del 13/11).
        await onNonPartita(e.message);
        return;
      }
      await onPartita(esito);
    } catch (e) {
      setErrore(e.message);
    }
  }

  async function butta() {
    try {
      await eliminaBozzaFattura(fattura.id);
      await onSalvata(null);
      onChiudi();
    } catch (e) {
      setErrore(e.message);
    }
  }

  return (
    <section className={card} data-prova="bozza-fattura">
      <h2 className="font-display testo-sala-grande text-b58-charcoal mb-1">
        {uscita ? `Fattura ${numeroFattura(fattura)} — correzione dopo lo scarto` : fattura?.id ? "Bozza di fattura" : "Nuova fattura"}
      </h2>
      {uscita ? (
        // Perché lo SdI l'ha scartata (pezzo 4): gli errori, come li ha scritti lo SdI.
        <p className="testo-sala text-b58-charcoal bg-b58-terracotta/10 rounded-lg px-3 py-2 mb-4" data-prova="motivo-scarto">
          {fattura?.esito_note || "Lo SdI l'ha scartata. Correggila e rimandala: il numero resta lo stesso."}
        </p>
      ) : (
        <p className="testo-sala text-b58-charcoal-soft mb-4">
          È una bozza: puoi cambiarla quante volte vuoi. Il numero lo prende quando la mandi («Emetti e manda»).
        </p>
      )}

      <div className="riga-campi">
        <div className="cella-larga">
          <label className={labelClass} htmlFor="fattura-cliente">Cliente</label>
          <select
            id="fattura-cliente"
            value={testata.cliente_id}
            onChange={(e) => setTestata((t) => ({ ...t, cliente_id: e.target.value }))}
            className={inputClass}
          >
            <option value="">scegli…</option>
            {clienti.map((c) => (
              <option key={c.id} value={c.id}>
                {nomeCliente(c)} · {c.partita_iva || c.codice_fiscale}
              </option>
            ))}
          </select>
        </div>
        <button type="button" onClick={() => setNuovoCliente(true)} className={`${bottoneSecondario} self-end`}>
          + Nuovo cliente
        </button>
      </div>
      {nuovoCliente && (
        <ClienteNuovo
          onAnnulla={() => setNuovoCliente(false)}
          onSalvato={async (c) => {
            setNuovoCliente(false);
            await onClienteNuovo();
            setTestata((t) => ({ ...t, cliente_id: c.id }));
          }}
        />
      )}

      <div className="riga-campi mt-3">
        <div>
          <label className={labelClass} htmlFor="fattura-data">Data</label>
          <input
            id="fattura-data"
            type="date"
            value={testata.data}
            disabled={uscita}
            onChange={(e) => setTestata((t) => ({ ...t, data: e.target.value }))}
            className={`${inputClass} campo-data`}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="fattura-pagamento">Pagato con</label>
          <select
            id="fattura-pagamento"
            value={testata.modalita_pagamento}
            onChange={(e) => setTestata((t) => ({ ...t, modalita_pagamento: e.target.value }))}
            className={inputClass}
          >
            {MODALITA_PAGAMENTO_FATTURA.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>
        <div className="cella-larga">
          <label className={labelClass} htmlFor="fattura-causale">Causale (facoltativa)</label>
          <input
            id="fattura-causale"
            value={testata.causale}
            onChange={(e) => setTestata((t) => ({ ...t, causale: e.target.value }))}
            className={inputClass}
            placeholder="es. Cena aziendale del 12/01"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 testo-sala text-b58-charcoal mt-3">
        <input
          type="checkbox"
          checked={testata.prezzi_ivati}
          disabled={uscita}
          onChange={(e) => setTestata((t) => ({ ...t, prezzi_ivati: e.target.checked }))}
        />
        I prezzi sono IVA inclusa (come sul conto)
        <Didascalia>
          Al ristorante il prezzo è già con l&apos;IVA: il totale della fattura resta quello pagato e l&apos;IVA si
          ricava dentro. Togli la spunta solo se i prezzi che scrivi sono senza IVA.
        </Didascalia>
      </label>

      <h3 className="testo-sala-grande text-b58-charcoal mt-5 mb-2">Righe</h3>
      <ul className="space-y-3" data-prova="righe-fattura">
        {righe.map((r, i) => (
          <li key={i} className="rounded-lg bg-b58-campo ring-1 ring-b58-charcoal/10 p-3">
            <div className="riga-campi">
              <div className="cella-larga">
                <label className={labelClass} htmlFor={`riga-${i}-descrizione`}>Cosa</label>
                <input
                  id={`riga-${i}-descrizione`}
                  value={r.descrizione}
                  onChange={(e) => cambiaRiga(i, "descrizione", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`riga-${i}-quantita`}>Quantità</label>
                <input
                  id={`riga-${i}-quantita`}
                  inputMode="decimal"
                  value={r.quantita}
                  onChange={(e) => cambiaRiga(i, "quantita", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`riga-${i}-prezzo`}>
                  Prezzo {testata.prezzi_ivati ? "(IVA incl.)" : "(senza IVA)"}
                </label>
                <input
                  id={`riga-${i}-prezzo`}
                  inputMode="decimal"
                  value={r.prezzo_unitario}
                  onChange={(e) => cambiaRiga(i, "prezzo_unitario", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`riga-${i}-iva`}>IVA</label>
                <select
                  id={`riga-${i}-iva`}
                  value={r.aliquota_iva}
                  onChange={(e) => cambiaRiga(i, "aliquota_iva", e.target.value)}
                  className={inputClass}
                >
                  {ALIQUOTE_IVA_FATTURA.map((a) => (
                    <option key={a} value={a}>{a}%</option>
                  ))}
                </select>
              </div>
              {Number(r.aliquota_iva) === 0 && (
                <div className="cella-larga">
                  <label className={labelClass} htmlFor={`riga-${i}-natura`}>Perché senza IVA</label>
                  <select
                    id={`riga-${i}-natura`}
                    value={r.natura}
                    onChange={(e) => cambiaRiga(i, "natura", e.target.value)}
                    className={inputClass}
                  >
                    <option value="">scegli…</option>
                    {NATURE_IVA.map((n) => (
                      <option key={n.value} value={n.value}>{n.label}</option>
                    ))}
                  </select>
                </div>
              )}
              {righe.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRighe((rr) => rr.filter((_, j) => j !== i))}
                  className={`${bottoneSecondario} self-end`}
                  aria-label={`Togli la riga ${i + 1}`}
                >
                  Togli
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setRighe((rr) => [...rr, { ...RIGA_VUOTA }])} className={`${bottoneSecondario} mt-3`}>
        + Aggiungi una riga
      </button>

      <dl className="mt-5 testo-sala text-b58-charcoal grid grid-cols-[auto_auto] gap-x-6 gap-y-1 w-fit" data-prova="totali-fattura">
        {totali.riepilogo.map((g) => (
          <div key={`${g.aliquota}|${g.natura ?? ""}`} className="contents">
            <dt className="text-b58-charcoal-soft">
              Imponibile al {g.aliquota}%{g.natura ? ` (${g.natura})` : ""}
            </dt>
            <dd className="text-right">{formatEUR(g.imponibile)} + IVA {formatEUR(g.imposta)}</dd>
          </div>
        ))}
        <dt className="font-medium">Totale</dt>
        <dd className="text-right font-medium">{formatEUR(totali.totale)}</dd>
        {caparraScelta && (
          <>
            <dt className="text-b58-charcoal-soft">Caparra già versata</dt>
            <dd className="text-right">−{formatEUR(caparraScelta.importo)}</dd>
            <dt className="font-medium">Da incassare</dt>
            <dd className="text-right font-medium">{formatEUR(Math.max(0, totali.totale - caparraScelta.importo))}</dd>
          </>
        )}
      </dl>
      {senzaTavolo && caparre.length > 0 && (
        <div className="mt-3">
          <label className={labelClass} htmlFor="fattura-caparra">Caparra già versata per questo evento</label>
          <select
            id="fattura-caparra"
            disabled={giaIncassata}
            value={testata.caparra_movimento_id ?? ""}
            onChange={(e) => setTestata((t) => ({ ...t, caparra_movimento_id: e.target.value || null }))}
            className={inputClass}
          >
            <option value="">Nessuna caparra</option>
            {caparre.map((c) => (
              <option key={c.movimento_id} value={c.movimento_id}>
                {formatEUR(c.importo)} · {c.cliente ?? "prenotazione cancellata"}
                {c.evento_il ? ` · evento del ${formatDate(c.evento_il)}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {caparraScelta && Number(caparraScelta.importo) > totali.totale && (
        <p className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 mt-3" role="status">
          La caparra è più grande della fattura: la differenza va restituita al cliente prima di mandarla.
        </p>
      )}
      {erroreCaparre && (
        <p className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 mt-3" role="alert">
          Non ho letto le caparre: se l&apos;evento ne ha una, non mandare la fattura adesso. ({erroreCaparre})
        </p>
      )}
      {totaleAtteso != null && Math.abs(totaleAtteso - totali.totale) >= 0.005 && (
        <p className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 mt-3" role="status">
          Il conto del tavolo era {formatEUR(totaleAtteso)}: la fattura fa {formatEUR(totali.totale)}. Controlla le righe
          (uno sconto, un omaggio, un piatto tolto).
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={salva} disabled={salvo} className={bottonePrimario} data-prova="salva-bozza">
          {salvo ? "Salvo…" : "Salva la bozza"}
        </button>
        <button type="button" onClick={onChiudi} className={bottoneSecondario}>Chiudi</button>
        <ConfermaDistruttiva
          etichetta={uscita ? "Rimanda allo SdI" : "Emetti e manda"}
          domanda={
            uscita
              ? `Rimandare la fattura ${numeroFattura(fattura)} corretta allo SdI, dalla PEC?`
              : "Emettere la fattura e mandarla allo SdI dalla PEC? Prende il numero e non si potrà più cancellare."
          }
          etichettaConferma={uscita ? "Sì, rimandala" : "Sì, emetti e manda"}
          onConferma={emettiEManda}
          attributi={{ "data-prova": "emetti-e-manda" }}
        />
        <button type="button" onClick={scaricaFileDiProva} className={bottoneSecondario} data-prova="file-di-prova">
          Scarica il file di prova
        </button>
        <Didascalia>
          È il file della fattura elettronica come partirà verso l&apos;Agenzia, con «BOZZA» al posto del numero. Non
          parte niente: serve a vedere se manca qualcosa e a farlo controllare a Laura.
        </Didascalia>
        {fattura?.id && !uscita && (
          <ConfermaDistruttiva
            etichetta="Butta la bozza"
            domanda={`Buttare la bozza per ${nomeCliente(clienti.find((c) => c.id === testata.cliente_id)) || "questo cliente"}?`}
            etichettaConferma="Sì, buttala"
            onConferma={butta}
          />
        )}
      </div>
      <ErroreDelGesto messaggio={errore} className="mt-2" />
      {problemiFile?.length > 0 && (
        <div role="alert" className="testo-sala text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 mt-3" data-prova="problemi-file">
          <p className="font-medium">Il file non si può fare ancora:</p>
          <ul className="list-disc pl-5">
            {problemiFile.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {problemiFile?.length === 0 && (
        <p role="status" className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 mt-3">
          File di prova scaricato: i dati per la fattura elettronica ci sono tutti.
        </p>
      )}
    </section>
  );
}

// La caparra copre tutto il totale: non c'è un saldo da incassare.
function copertaDallaCaparra(f) {
  return f.caparra != null && f.totale != null && Number(f.caparra.amount) >= Number(f.totale);
}

// I soldi di una fattura uscita (pezzo 5a, 13/11/2026), detti in una riga.
function incassoDi(f) {
  if (f.order_id && f.conto?.status === "da_incassare") return "Il conto è ancora da incassare: si incassa da Cassa, Da incassare.";
  if (f.order_id) return "Pagata al tavolo: l'incasso è quello del conto.";
  const inc = (f.incasso ?? [])[0];
  const caparra = f.caparra ? ` · ${formatEUR(f.caparra.amount)} erano la caparra` : "";
  if (inc) {
    return `Incassata il ${formatDate(inc.movement_date)} · ${inc.mezzo === "cassa" ? "in cassa" : "in banca"}${caparra}`;
  }
  if (copertaDallaCaparra(f)) return "Pagata con la caparra già versata: non entra altro.";
  if (f.modalita_pagamento === "MP05" || f.modalita_pagamento === "MP02") {
    return "Da incassare: quando carichi l'estratto conto il bonifico si abbina da solo (se porta il numero della fattura) o te lo propone.";
  }
  if (["inviata", "consegnata", "messa_a_disposizione"].includes(f.stato)) {
    return "Da incassare: l'incasso non si è scritto da solo. Se l'hai preso, premi «Segna incassata».";
  }
  return "Da incassare: l'incasso si scrive da solo quando parte.";
}

/** Le fatture partite, senza tavolo e senza incasso: si possono segnare incassate a mano. */
function daIncassareAMano(f) {
  return (
    f.numero != null &&
    !f.order_id &&
    !copertaDallaCaparra(f) &&
    (f.incasso ?? []).length === 0 &&
    ["inviata", "consegnata", "messa_a_disposizione"].includes(f.stato)
  );
}

// ---------------------------------------------------------------------
// LA PAGINA
// ---------------------------------------------------------------------
export default function FattureClientiHome() {
  const [params, setParams] = useSearchParams();
  const [fatture, setFatture] = useState([]);
  const [clienti, setClienti] = useState([]);
  const [societa, setSocieta] = useState(null);
  const [aperta, setAperta] = useState(null); // null | "nuova" | id
  const [daConto, setDaConto] = useState(null); // { fattura, totale }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [esitoInvio, setEsitoInvio] = useState(null); // la frase dopo una spedizione
  const [mandando, setMandando] = useState(null); // id della «da inviare» che sta ripartendo

  // Due riletture ravvicinate: vale solo l'ultima.
  const letturaFatture = useRef(0);
  async function leggiFatture() {
    const mia = ++letturaFatture.current;
    const righe = await listFattureEmesse();
    if (mia === letturaFatture.current) setFatture(righe);
  }
  async function leggiClienti() {
    setClienti(await listClientiFattura());
  }
  async function leggiSocieta() {
    setSocieta((await getEntities()).srls ?? null);
  }

  useEffect(() => {
    Promise.all([leggiFatture(), leggiClienti(), leggiSocieta()])
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Dal conto di un tavolo (Cassa → «Prepara la fattura»).
  const ordineId = params.get("ordine");
  useEffect(() => {
    if (!ordineId) return;
    // Se nel frattempo si sceglie un altro conto, la risposta di prima si butta: la bozza nascerebbe coi piatti di un altro.
    let superata = false;
    setDaConto(null);
    setError("");
    Promise.all([getOrder(ordineId), getServiceSettings(), incassoConto(ordineId)])
      .then(([order, impostazioni, incassato]) => {
        if (superata) return;
        const { righe, totale } = righeDalConto(order, impostazioni?.coperto_price, incassato);
        setDaConto({
          fattura: {
            order_id: order.id,
            causale: `Conto del tavolo ${order.table_label ?? ""}`.trim(),
            righe: righe.map((r, i) => ({ ...r, posizione: i + 1 })),
          },
          totale,
        });
        setAperta("nuova");
      })
      .catch((e) => {
        if (superata) return;
        setError(`Non riesco a leggere il conto del tavolo: ${e.message}`);
        // Si toglie il conto dall'indirizzo: così ripremere «Prepara fattura» sulla stessa riga riprova davvero.
        setParams(
          (prima) => {
            prima.delete("ordine");
            return prima;
          },
          { replace: true },
        );
      });
    return () => {
      superata = true;
    };
  }, [ordineId, setParams]);

  // Le fatture promesse ai clienti e non ancora preparate. null = sto leggendo, NON_LETTO = non lo so.
  const [daEmettere, setDaEmettere] = useState(null);
  useEffect(() => {
    // Se la lettura fallisce lo dice il riquadro qui sotto, e il resto della pagina funziona.
    let superata = false;
    contiConFatturaDaEmettere()
      .then((c) => !superata && setDaEmettere(c))
      .catch(() => !superata && setDaEmettere(NON_LETTO));
    return () => {
      superata = true;
    };
  }, [fatture]);

  const fatturaAperta = aperta && aperta !== "nuova" ? fatture.find((f) => f.id === aperta) : null;

  function fraseInvio(esito) {
    if (!esito) return "Fatto.";
    return esito.simulato
      ? `Fattura ${esito.numero} pronta (${esito.nome_file}). PROVA: qui non parte davvero, nessuna mail allo SdI.`
      : `Fattura ${esito.numero} partita dalla PEC verso lo SdI (${esito.nome_file}). La risposta dello SdI arriva nella PEC.`;
  }

  async function partita(esito) {
    setError("");
    setEsitoInvio(fraseInvio(esito));
    await leggiFatture();
    chiudi();
  }

  async function nonPartita(messaggio) {
    setEsitoInvio(null);
    setError(messaggio);
    await leggiFatture().catch((e) => setError((m) => `${m ? `${m} ` : ""}La lista non si è riletta: ${e.message}`));
    chiudi();
  }

  // Un invio rimasto a metà: il titolare ha guardato nella posta inviata.
  // Disfare un incasso abbinato per sbaglio (pezzo 5a): il bonifico torna
  // fra i movimenti della banca da abbinare.
  async function annullaIncasso(fatturaId) {
    setError("");
    setEsitoInvio(null);
    try {
      await annullaIncassoFattura(fatturaId);
      setEsitoInvio("Incasso annullato: il bonifico è tornato fra i movimenti della banca da abbinare.");
    } catch (e) {
      setError(e.message);
    } finally {
      await leggiFatture().catch((e) => setError((m) => `${m ? `${m} ` : ""}La lista non si è riletta: ${e.message}`));
    }
  }

  // L'incasso a mano (pezzo 5a): per quando non si è scritto da solo.
  async function incassaAMano(f) {
    setError("");
    setEsitoInvio(null);
    try {
      await incassaFatturaAMano(f.id, null);
      setEsitoInvio(
        `Fattura ${numeroFattura(f)} segnata incassata oggi, ${f.modalita_pagamento === "MP01" ? "in cassa" : "in banca"}.`
      );
    } catch (e) {
      setError(e.message);
    } finally {
      await leggiFatture().catch((e) => setError((m) => `${m ? `${m} ` : ""}La lista non si è riletta: ${e.message}`));
    }
  }

  async function sblocca(invioId, partito) {
    setError("");
    setEsitoInvio(null);
    try {
      await sbloccaInvioFattura(invioId, partito);
      setEsitoInvio(
        partito
          ? "Segnata come partita. La risposta dello SdI arriva nella PEC."
          : "Segnata come non partita: ora puoi premere «Manda»."
      );
    } catch (e) {
      setError(e.message);
    } finally {
      await leggiFatture().catch((e) => setError((m) => `${m ? `${m} ` : ""}La lista non si è riletta: ${e.message}`));
    }
  }

  // Una «da inviare» è numerata ma non è partita (la PEC non ha risposto):
  // riparte con lo stesso numero.
  async function rimanda(id) {
    setMandando(id);
    setError("");
    setEsitoInvio(null);
    try {
      setEsitoInvio(fraseInvio(await spedisciFattura(id)));
    } catch (e) {
      setError(e.message);
    } finally {
      setMandando(null);
      await leggiFatture().catch((e) => setError((m) => `${m ? `${m} ` : ""}La lista non si è riletta: ${e.message}`));
    }
  }

  const [pecInProva, setPecInProva] = useState(false);
  async function provaPec() {
    setPecInProva(true);
    setError("");
    setEsitoInvio(null);
    try {
      setEsitoInvio((await provaLaPec())?.messaggio ?? "La PEC risponde.");
    } catch (e) {
      setError(e.message);
    } finally {
      setPecInProva(false);
    }
  }

  function chiudi() {
    setAperta(null);
    setDaConto(null);
    if (ordineId) {
      params.delete("ordine");
      setParams(params, { replace: true });
    }
  }

  return (
    <div className="testo-sala max-w-4xl mx-auto pb-16">
      <h1 className="font-display text-2xl md:text-3xl text-b58-charcoal mb-1">
        Fatture ai clienti{" "}
        <Didascalia>
          Le fatture che Borgo 58 fa ai clienti che la chiedono. Prepari la bozza e la mandi: parte dalla PEC verso
          l&apos;Agenzia. La risposta (consegnata o scartata) la leggerà MEMO, col prossimo aggiornamento.
        </Didascalia>
      </h1>
      <p className="testo-sala text-b58-charcoal-soft mb-6">Prepari la fattura e la mandi da qui, dalla PEC di Borgo 58.</p>

      {error && (
        <p role="alert" className="testo-sala text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 mb-4">
          {error}
        </p>
      )}

      {esitoInvio && (
        <p role="status" className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 mb-4" data-prova="esito-invio">
          {esitoInvio}
        </p>
      )}

      {loading ? (
        <p>Caricamento…</p>
      ) : (
        <>
          {/* La chiave rinnova il modulo quando i dati salvati tornano dal database. */}
          {societa && <DatiSocieta key={JSON.stringify(societa)} societa={societa} onSalvata={leggiSocieta} />}

          {!aperta && nonLetto(daEmettere) && (
            <p role="alert" className="testo-sala text-b58-terracotta-dark-testo mb-4">
              Non riesco a leggere le fatture ancora da preparare. Non vuol dire che non ce ne siano.
            </p>
          )}
          {!aperta && !nonLetto(daEmettere) && daEmettere?.length > 0 && (
            <section className="mb-6" data-fatture-da-emettere>
              <h2 className="font-display text-xl text-b58-charcoal mb-2">Fatture da preparare</h2>
              <p className="text-b58-charcoal-soft mb-2">
                Se una di queste l&apos;hai già fatta in un altro modo, segnalala in Cassa, Incassato e scontrinato: lì il conto
                compare solo dopo che è stato incassato, e per i mesi scorsi vanno cambiate le date.
              </p>
              <ul className="space-y-2">
                {daEmettere.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {c.table_label ?? "Conto senza tavolo"} · {formatDate(c.closed_at)}
                      {c.nome_da_incassare ? ` · ${c.nome_da_incassare}` : ""}
                      {c.status === "da_incassare" ? " · ancora da incassare" : ""}
                    </span>
                    <Link
                      to={`/fatture-clienti?ordine=${c.id}`}
                      aria-label={`Prepara fattura, ${c.table_label ?? "conto senza tavolo"}, ${formatDate(c.closed_at)}`}
                      className={`${bottoneSecondario} inline-flex items-center`}>
                      Prepara fattura
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {aperta ? (
            <Bozza
              key={aperta === "nuova" ? `nuova-${ordineId ?? ""}-${daConto ? "conto" : ""}` : aperta}
              fattura={aperta === "nuova" ? daConto?.fattura ?? null : fatturaAperta}
              totaleAtteso={aperta === "nuova" ? daConto?.totale ?? null : null}
              clienti={clienti}
              societa={societa}
              onClienteNuovo={leggiClienti}
              onSalvata={async (id) => {
                await leggiFatture();
                if (id) setAperta(id);
                setDaConto(null);
              }}
              onChiudi={chiudi}
              onPartita={partita}
              onNonPartita={nonPartita}
            />
          ) : (
            <button type="button" onClick={() => setAperta("nuova")} className={`${bottonePrimario} mb-6`}>
              + Nuova fattura
            </button>
          )}

          <section className={card}>
            <h2 className="font-display testo-sala-grande text-b58-charcoal mb-3">Le fatture</h2>
            {fatture.length === 0 ? (
              <p className="testo-sala text-b58-charcoal-soft">Nessuna fattura ancora.</p>
            ) : (
              <ul className="divide-y divide-b58-charcoal/10" data-prova="elenco-fatture">
                {fatture.map((f) => {
                  const modificabile = f.stato === "bozza" || f.stato === "scartata";
                  // Un invio rimasto «in partenza»: forse è partito, forse no.
                  const fermo = (f.invii ?? []).find((i) => i.stato === "in_partenza");
                  // Una scartata corretta ha righe nuove: il totale congelato è quello vecchio.
                  const t =
                    modificabile || f.totale == null
                      ? totaliFattura(f.righe ?? [], { prezziIvati: f.prezzi_ivati }).totale
                      : f.totale;
                  return (
                    <li key={f.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <span className="testo-sala text-b58-charcoal">
                        <span className="font-medium">{numeroFattura(f) ?? "bozza"}</span>
                        <span className="text-b58-charcoal-soft">
                          {" "}· {formatDate(f.data)} · {nomeCliente(f.cliente)} · {formatEUR(t)} ·{" "}
                          {labelFor(STATI_FATTURA_EMESSA, f.stato)}
                        </span>
                        {/* La risposta dello SdI (pezzo 4): perché è scartata, o che è nel cassetto fiscale. */}
                        {(f.stato === "scartata" || f.stato === "messa_a_disposizione") && f.esito_note && (
                          <span className="block text-b58-charcoal-soft" data-prova="esito-sdi">
                            {f.esito_note}
                          </span>
                        )}
                        {/* I soldi (pezzo 5a). */}
                        {f.numero != null && (
                          <span className="block text-b58-charcoal-soft" data-prova="incasso-fattura">
                            {incassoDi(f)}
                          </span>
                        )}
                      </span>
                      {daIncassareAMano(f) && (
                        <ConfermaDistruttiva
                          etichetta="Segna incassata"
                          domanda={`La fattura ${numeroFattura(f)} è stata pagata? Si scrive l'entrata di oggi ${f.modalita_pagamento === "MP01" ? "in cassa" : "in banca"}.`}
                          etichettaConferma="Sì, incassata"
                          onConferma={() => incassaAMano(f)}
                          attributi={{ "data-prova": "incassa-a-mano" }}
                        />
                      )}
                      {(f.incasso ?? []).length > 0 && (
                        <ConfermaDistruttiva
                          etichetta="Annulla l'incasso"
                          domanda={`Annullare l'incasso della fattura ${numeroFattura(f)}? Se veniva da un bonifico, il bonifico torna da abbinare.`}
                          etichettaConferma="Sì, annulla"
                          onConferma={() => annullaIncasso(f.id)}
                        />
                      )}
                      {modificabile && (
                        <button type="button" onClick={() => setAperta(f.id)} className={bottoneSecondario}>
                          Apri
                        </button>
                      )}
                      {fermo && (
                        <div className="w-full testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2" data-prova="invio-fermo">
                          <p>
                            L&apos;invio del file {fermo.nome_file} si è fermato a metà: potrebbe essere partito. Guarda
                            nella <strong>posta inviata</strong> della PEC{societa?.pec ? ` (${societa.pec})` : ""} e dimmi:
                          </p>
                          <div className="flex flex-wrap gap-3 mt-2">
                            <ConfermaDistruttiva
                              etichetta="C'è: è partita"
                              domanda={`Il file ${fermo.nome_file} è nella posta inviata della PEC?`}
                              etichettaConferma="Sì, c'è"
                              onConferma={() => sblocca(fermo.id, true)}
                            />
                            <ConfermaDistruttiva
                              etichetta="Non c'è"
                              domanda={`Il file ${fermo.nome_file} NON è nella posta inviata? Poi potrai rimandarla.`}
                              etichettaConferma="Sì, non c'è"
                              onConferma={() => sblocca(fermo.id, false)}
                            />
                          </div>
                        </div>
                      )}
                      {f.stato === "da_inviare" && !fermo && (
                        <button
                          type="button"
                          onClick={() => rimanda(f.id)}
                          disabled={mandando != null}
                          className={bottonePrimario}
                          data-prova="rimanda-fattura"
                        >
                          {mandando === f.id ? "Mando…" : "Manda"}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={card}>
            <h2 className="font-display testo-sala-grande text-b58-charcoal mb-1">La PEC per lo SdI</h2>
            <p className="testo-sala text-b58-charcoal-soft mb-3">
              Le fatture partono dalla PEC di Borgo 58. Dopo aver messo utente e password nei Secrets di Supabase, prova
              qui che funzionino: non parte niente.
            </p>
            <button type="button" onClick={provaPec} disabled={pecInProva} className={bottoneSecondario} data-prova="prova-pec">
              {pecInProva ? "Provo…" : "Prova la PEC"}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
