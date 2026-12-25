import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  annullaPagamentoFattura,
  anteprimaPagamento,
  collegaDocumentoAFattura,
  createSupplierInvoice,
  creditiFornitore,
  creditiPerFattura,
  deleteSupplierInvoice,
  eliminaNotaCredito,
  listSupplierInvoices,
  markInvoicePaid,
  markInvoicePaidInRate,
  registraNotaCredito,
  segnaInvestimentoFattura,
  ultimeFatturePagate,
  updateSupplierInvoice,
} from "../../lib/api/supplierInvoices";
import { getDocumentUrl, listDocuments } from "../../lib/api/documents";
import { listSuppliers } from "../../lib/api/suppliers";
import { getEntities } from "../../lib/api/entities";
import { PAYMENT_METHODS, formatDate, formatEUR, labelFor, oggiLocale } from "../../lib/constants";
import { documentiCollegabili, senzaSocieta } from "../../lib/calcoli/documentiCollegabili";
import {
  SCELTA_HO_PAGATO_IO,
  anticipoDallaFattura,
  eFatturaPagataConAnticipo,
  etichettaPagamento,
  importoDaAnticipare,
} from "../../lib/calcoli/fatturaAnticipo";
import { createAnticipazione, listTagAnticipazioni } from "../../lib/api/anticipazioni";
import PagamentoARate from "../../components/PagamentoARate";
import { SCELTA_A_RATE } from "../../lib/calcoli/pagamentoARate";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import Didascalia from "../../components/Didascalia";
import FormNotaCredito from "../../components/FormNotaCredito";
import { SpuntaConVoce } from "../../components/SceltaVoce";
import {
  AvvisoContoPersonale,
  ErroreDelGesto,
  FraseAnticipoPagaFattura,
  SceltaFondi,
} from "../../components/HoPagatoIo";

const emptyForm = {
  entity_id: "",
  supplier_id: "",
  invoice_number: "",
  invoice_date: "",
  due_date: "",
  amount: "",
  document_reference: "",
  note: "",
};

// Stesso criterio di urgenza già usato in Magazzino per le scadenze.
const dueUrgency = (dateStr) => {
  if (!dateStr) return "neutral";
  const days = (new Date(dateStr) - new Date()) / (1000 * 60 * 60 * 24);
  if (days < 3) return "danger";
  if (days < 7) return "warning";
  return "neutral";
};

const QUANTE_PAGATE = 20;

export default function FattureFornitoriHome() {
  const [daPagare, setDaPagare] = useState([]);
  const [pagate, setPagate] = useState({ righe: [], quante: 0 });
  // Il debito INTERO, che nessun filtro tocca: vedi ricarica.
  const [tutteDaPagare, setTutteDaPagare] = useState([]);
  // Il credito ancora da usare, per fornitore: sono soldi di Alessio, e un
  // credito che nessuno ricorda è un credito perso.
  const [crediti, setCrediti] = useState([]);
  // ⚠️ IL FILTRO PUO' ARRIVARE DALL'INDIRIZZO (23/08, blocco 6): dalla
  // scheda di un fornitore si arriva qui gia' filtrato su di lui. Si
  // legge SOLO all'apertura — poi comanda chi tocca i filtri, altrimenti
  // l'indirizzo tornerebbe a imporre la sua scelta a ogni ricarica.
  const [parametri] = useSearchParams();
  // 🔴 UNA SEZIONE PER VOLTA (29/08/2026). Le due liste erano gia'
  // separate — «Da pagare» e «Pagate di recente» — ma stavano una sotto
  // l'altra: sul telefono si scorre dentro le pagate cercando quelle da
  // pagare, che e' il contrario di quello che si e' venuti a fare.
  const [sezione, setSezione] = useState("da_pagare");
  // 🔴 L'ORDINE PARTE DALLA SCADENZA, ed e' la domanda con cui si apre
  // questa schermata: «cosa devo pagare adesso». Gli altri servono a
  // guardare, non a decidere.
  const [ordine, setOrdine] = useState("scadenza");
  const [filtri, setFiltri] = useState({
    supplierId: parametri.get("fornitore") ?? "",
    dal: "",
    al: "",
  });
  const [entities, setEntities] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [documenti, setDocumenti] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Un avviso che NON è un guasto: cosa è cambiato dopo un gesto. Sta a
  // parte dal rosso perché leggere il rosso su una cosa andata bene insegna
  // a ignorare il rosso vero.
  const [avviso, setAvviso] = useState("");
  // ⚠️ IL RIFIUTO VA MOSTRATO ACCANTO ALLA RIGA SU CUI SI È PREMUTO
  // (difetto n. 2 del collaudo, 17/08). Il messaggio in cima alla pagina era
  // ottimo e non l'ha visto nessuno: Alessio stava a metà schermata, non ha
  // capito se la fattura fosse stata cancellata, e l'istinto è premere di
  // nuovo. Un rifiuto lontano dal gesto è un rifiuto che non c'è.
  const [erroreRiga, setErroreRiga] = useState(null);

  // Come si ordinano le due liste. ⚠️ L'ordine si applica a una COPIA:
  // riordinare l'elenco che arriva dal database cambierebbe anche quello
  // che le altre parti della schermata leggono.
  const ordinate = (righe) =>
    [...righe].sort((a, b) => {
      if (ordine === "importo") return Number(b.da_pagare ?? b.amount) - Number(a.da_pagare ?? a.amount);
      if (ordine === "fornitore") return (a.supplier?.name ?? "").localeCompare(b.supplier?.name ?? "");
      if (ordine === "data") return (b.invoice_date ?? "").localeCompare(a.invoice_date ?? "");
      // Scadenza: le piu' vicine per prime, e chi non ce l'ha in fondo —
      // una fattura senza scadenza non e' «scaduta oggi».
      const sa = a.due_date ?? "9999-12-31";
      const sb = b.due_date ?? "9999-12-31";
      return sa.localeCompare(sb);
    });

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [payingId, setPayingId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("bonifico");
  // Il giorno in cui i soldi escono: di partenza oggi, e con l'assegno lo
  // si sposta in avanti. Non ha un valore predefinito «fra 30 giorni»: una
  // data inventata da me sposterebbe il saldo di chi non ci ha pensato.
  // ⚠️ CALENDARIO: un bonifico non appartiene a una serata (perimetro del
  // 19/08). Qui `oggiLocale()` è la risposta giusta, non una dimenticanza.
  const [dataUscita, setDataUscita] = useState(oggiLocale());
  const [riferimento, setRiferimento] = useState("");
  const [paying, setPaying] = useState(false);
  // I crediti proponibili su QUESTA fattura, quali si è scelto di usare, e
  // i numeri che ne uscirebbero — che arrivano dal database, non da una
  // somma fatta qui: due crediti da 30 su una fattura da 40 si applicano
  // per 40 in tutto, e una somma in schermata direbbe 60.
  const [creditiFattura, setCreditiFattura] = useState([]);
  const [noteScelte, setNoteScelte] = useState([]);
  const [anteprima, setAnteprima] = useState(null);
  // 🔴 «HO PAGATO IO» DAL MENU «COME PAGHI» (13/11/2026, richiesta di
  //    Alessio: Fabio Lorito 1992/2026, 235 €, pagata coi suoi contanti).
  //    Fa ESATTAMENTE quello del riquadro «Ho pagato io» in /cassa/personale:
  //    stessa funzione (`createAnticipazione` → `registra_anticipazione`),
  //    stesse regole (importo = quanto resta da pagare, un motivo, l'avviso
  //    del conto personale). La fattura diventa «pagata (anticipo)», la cassa
  //    non si muove, il debito verso di lui resta in Cassa.
  // ⚠️ I motivi si chiedono solo quando si sceglie «Ho pagato io»: chi paga
  //    con un bonifico non ha bisogno di leggerli. `null` = non ancora letti.
  const [motivi, setMotivi] = useState(null);
  const [motivoId, setMotivoId] = useState("");
  const [fondi, setFondi] = useState("contanti");
  const hoPagatoIo = paymentMethod === SCELTA_HO_PAGATO_IO;
  // «Pagata a rate» (24/12/2026): ha pagato un finanziatore (es. Klarna), la
  // societa' lo rimborsa a rate. Fuori da PAYMENT_METHODS come «Ho pagato io»:
  // lo scrive paga_fattura_a_rate, non il menu del pagamento secco.
  const aRate = paymentMethod === SCELTA_A_RATE;
  const [datiRate, setDatiRate] = useState({ rate: [], costoExtra: 0, finanziatore: "", ok: false });
  // Il pannello «normale» (crediti, uscita unica, riferimento) non vale ne' per
  // «Ho pagato io» ne' per «a rate».
  const pagamentoSecco = !hoPagatoIo && !aRate;

  // ⚠️ Il modulo «Nuova fattura» nasce CHIUSO (piccolezza del collaudo,
  // 17/08): occupava il posto più visibile della schermata pur essendo il
  // gesto più raro — le fatture arrivano dalla posta o si registrano una
  // volta ogni tanto, mentre quello che si guarda ogni giorno è cosa c'è da
  // pagare. Lo spazio in alto va a chi lo usa di più.
  const [nuovaAperta, setNuovaAperta] = useState(false);
  const [notaPerId, setNotaPerId] = useState(null);
  const [docPerId, setDocPerId] = useState(null);

  // Le due liste si chiedono separate: quelle da pagare tutte (è l'elenco
  // di cosa c'è da fare), le pagate solo le ultime.
  //
  // ⚠️ E IL DEBITO TOTALE SI CHIEDE A PARTE, SENZA FILTRI. È la decisione
  // che conta di tutto il n. 9: un totale «da pagare» che si rimpicciolisce
  // perché si è filtrato un fornitore somiglia in tutto a un debito più
  // piccolo. Il filtro cambia cosa si GUARDA, non quanto si DEVE — e la
  // schermata dichiara che il totale è intero quando un filtro è attivo.
  const ricarica = async (f = filtri, enti = entities) => {
    const [aperte, chiuse, tutteAperte] = await Promise.all([
      listSupplierInvoices({ status: "da_pagare", supplierId: f.supplierId, dal: f.dal, al: f.al }),
      ultimeFatturePagate(QUANTE_PAGATE, f),
      listSupplierInvoices({ status: "da_pagare" }),
    ]);
    setDaPagare(aperte);
    setPagate(chiuse);
    setTutteDaPagare(tutteAperte);

    // ⚠️ I crediti si chiedono per SOCIETÀ, e per tutte quelle che
    // esistono: un credito con un fornitore dell'azienda agricola non è
    // spendibile dalla S.r.l.s., e mescolarli darebbe un numero che non è
    // di nessuna delle due (stessa regola dei totali del «da pagare»).
    const lista = [enti?.srls, enti?.agricola].filter(Boolean);
    const perEnte = await Promise.all(
      lista.map(async (e) => (await creditiFornitore(e.id)).map((c) => ({ ...c, societa: e.name })))
    );
    setCrediti(perEnte.flat());
  };

  const load = async () => {
    const ent = await getEntities();
    setEntities(ent);
    setForm((f) => (f.entity_id ? f : { ...f, entity_id: ent.srls.id }));
    const [, sup, doc] = await Promise.all([
      ricarica(filtri, ent),
      listSuppliers(ent.srls.id),
      listDocuments(),
    ]);
    setSuppliers(sup);
    setDocumenti(doc ?? []);
  };

  useEffect(() => {
    setLoading(true);
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // Solo al primo montaggio: `load` legge lo stato iniziale e i ricarichi
    // successivi li fanno i gesti, non l'effetto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ⚠️ Due società, due debiti — mai un totale solo. La S.r.l.s. e
  // l'azienda agricola sono due soggetti fiscali distinti: chi paga le
  // fatture dell'una non sono i soldi dell'altra, e un numero che le
  // somma non è il debito di nessuna delle due. Si mostra un totale per
  // società, e solo per quelle che hanno qualcosa da pagare.
  //
  // ⚠️ E si somma `da_pagare`, non `amount`: con una nota di credito
  // addosso il debito è più basso dell'importo della fattura, e sommare
  // gli importi direbbe di dover pagare soldi che non si devono più.
  const totaliPerSocieta = useMemo(() => {
    const per = new Map();
    for (const i of tutteDaPagare) {
      const nome = i.entity?.name ?? "Senza società";
      const riga = per.get(nome) ?? { nome, totale: 0, quante: 0, scalato: 0 };
      riga.totale += Number(i.da_pagare ?? i.amount);
      riga.scalato += Number(i.note_scalate ?? 0);
      riga.quante += 1;
      per.set(nome, riga);
    }
    return [...per.values()].sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  }, [tutteDaPagare]);

  const inputClass =
    "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
  const labelClass = "block testo-sala text-b58-charcoal-soft mb-1";

  const filtroAttivo = Boolean(filtri.supplierId || filtri.dal || filtri.al);

  // Il filtro cambia e si ricarica subito: nessun pulsante «cerca», che su
  // tre campi sarebbe un passaggio in piu' per niente.
  const cambiaFiltro = async (patch) => {
    const nuovi = { ...filtri, ...patch };
    setFiltri(nuovi);
    setError("");
    try {
      await ricarica(nuovi);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleEntityChange = async (entityId) => {
    setForm((f) => ({ ...f, entity_id: entityId, supplier_id: "" }));
    setSuppliers(await listSuppliers(entityId));
  };

  const handleAdd = async () => {
    if (!form.supplier_id || !form.invoice_date || !form.amount) return;
    setSaving(true);
    setError("");
    try {
      await createSupplierInvoice({
        entityId: form.entity_id,
        supplierId: form.supplier_id,
        invoiceNumber: form.invoice_number,
        invoiceDate: form.invoice_date,
        dueDate: form.due_date,
        amount: Number(form.amount),
        documentReference: form.document_reference,
        note: form.note,
      });
      setForm((f) => ({ ...emptyForm, entity_id: f.entity_id }));
      await ricarica();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Aprire il modulo del pagamento chiede al database due cose: quali
  // crediti si potrebbero usare, e cosa uscirebbe senza usarne nessuno.
  const apriPagamento = async (inv) => {
    setPayingId(inv.id);
    setPaymentMethod("bonifico");
    setFondi("contanti");
    setDataUscita(oggiLocale());
    setRiferimento("");
    setNoteScelte([]);
    setCreditiFattura([]);
    setAnteprima(null);
    setError("");
    setErroreRiga(null);
    try {
      await ricaricaAnteprima(inv.id, () => []);
    } catch (e) {
      setErroreRiga({ id: inv.id, messaggio: e.message, dove: "pagamento" });
    }
  };

  // Scegliere «Ho pagato io» legge i motivi (una volta sola): senza un
  // motivo la nota non si scrive, come in /cassa/personale.
  const cambiaComePaghi = async (invId, valore) => {
    setPaymentMethod(valore);
    setErroreRiga(null);
    if (valore === SCELTA_A_RATE) {
      // Le rate si calcolano sul netto SENZA crediti: l'anteprima torna a quella.
      setNoteScelte([]);
      // ⚠️ Il dovuto va a zero finche' l'anteprima senza crediti non arriva:
      //    il pulsante resta spento, e se la ricarica fallisce non si paga
      //    su un importo ridotto da un credito che qui non si usa.
      setAnteprima(null);
      try {
        await ricaricaAnteprima(invId, () => []);
      } catch (e) {
        setErroreRiga({ id: invId, messaggio: e.message, dove: "pagamento" });
      }
      return;
    }
    if (valore !== SCELTA_HO_PAGATO_IO || motivi !== null) return;
    try {
      const letti = await listTagAnticipazioni({ soloAttivi: true });
      setMotivi(letti);
      setMotivoId((m) => m || letti[0]?.id || "");
    } catch (e) {
      setErroreRiga({ id: invId, messaggio: `Non riesco a leggere i motivi: ${e.message} Per riprovare scegli un altro modo e poi di nuovo «Ho pagato io».`, dove: "pagamento" });
    }
  };

  // I due numeri del pannello — quali crediti si possono usare e cosa
  // uscirebbe — si chiedono sempre al database. `trasforma` serve a togliere
  // dalle scelte una nota che nel frattempo è sparita.
  const ricaricaAnteprima = async (invId, trasforma = (s) => s) => {
    const scelte = trasforma(noteScelte);
    setNoteScelte(scelte);
    const [proposte, ante] = await Promise.all([
      creditiPerFattura(invId),
      anteprimaPagamento(invId, scelte),
    ]);
    setCreditiFattura(proposte);
    setAnteprima(ante);
  };

  const cambiaCredito = async (invId, notaId) => {
    try {
      await ricaricaAnteprima(invId, (scelte) =>
        scelte.includes(notaId) ? scelte.filter((x) => x !== notaId) : [...scelte, notaId]
      );
    } catch (e) {
      // Nel pannello del pagamento, sotto il pulsante (revisione del 13/11).
      setErroreRiga({ id: invId, messaggio: e.message, dove: "pagamento" });
    }
  };

  const handlePay = async (id) => {
    setPaying(true);
    setError("");
    try {
      setErroreRiga(null);
      if (hoPagatoIo) {
        const inv = daPagare.find((r) => r.id === id);
        if (!inv) throw new Error("La fattura non è più fra quelle da pagare: ricarica la pagina.");
        await createAnticipazione(anticipoDallaFattura(inv, { pagataIl: dataUscita, tagId: motivoId, fondi }));
        // ⚠️ DA QUI L'ANTICIPO È SCRITTO (revisione ecc del 13/11): se poi la
        //    ricarica fallisce, l'errore non deve finire nel pannello — si
        //    leggerebbe «non è andata» e si registrerebbe una seconda volta.
        setPayingId(null);
        setAvviso(
          `Registrato «Ho pagato io»: la fattura di ${inv.supplier?.name ?? "fornitore"} è pagata (anticipo) e la società ti deve ${formatEUR(importoDaAnticipare(inv))}. Lo trovi in Cassa → Ho messo di tasca mia.`
        );
        try {
          await ricarica();
        } catch (e) {
          setError(`«Ho pagato io» è registrato, ma non riesco ad aggiornare l'elenco: ricarica la pagina. (${e.message})`);
        }
        return;
      }
      if (aRate) {
        const inv = daPagare.find((r) => r.id === id);
        if (!inv) throw new Error("La fattura non è più fra quelle da pagare: ricarica la pagina.");
        if (!datiRate.ok) throw new Error("Le rate non tornano: correggile prima di confermare.");
        await markInvoicePaidInRate(id, datiRate);
        // ⚠️ Da qui il pagamento è scritto: se la ricarica fallisce non si
        //    deve leggere «non è andata», o si registrerebbe due volte.
        setPayingId(null);
        setAvviso(
          `Registrato il pagamento a rate: la fattura di ${inv.supplier?.name ?? "fornitore"} è pagata e in prima nota ci sono ${datiRate.rate.length} rate. Le future le trovi fra le uscite attese.`
        );
        try {
          await ricarica();
        } catch (e) {
          setError(`Il pagamento a rate è registrato, ma non riesco ad aggiornare l'elenco: ricarica la pagina. (${e.message})`);
        }
        return;
      }
      await markInvoicePaid(id, {
        paymentMethod,
        dataUscita,
        riferimento,
        noteDaUsare: noteScelte,
      });
      setPayingId(null);
      await ricarica();
    } catch (e) {
      // 🔴 Accanto al pulsante, dentro il pannello del pagamento (13/11).
      setErroreRiga({ id, messaggio: e.message, dove: "pagamento" });
    } finally {
      setPaying(false);
    }
  };

  const handleDelete = async (id) => {
    setError("");
    setErroreRiga(null);
    try {
      await deleteSupplierInvoice(id);
      await ricarica();
    } catch (e) {
      // Accanto alla riga, non in cima alla pagina.
      setErroreRiga({ id, messaggio: e.message });
    }
  };

  // ⚠️ Correggere invece di «cancella e rifai» (Blocco 5.2 del mandato di
  // correzione). Su una fattura già pagata l'importo NON si tocca da qui:
  // quel numero è uscito dalla cassa, e cambiarlo lo scollegherebbe in
  // silenzio dal movimento che lo giustifica. Per quello si annulla prima
  // il pagamento — è la stessa regola del Blocco 1, e Alessio l'ha
  // confermata come precedente per i casi analoghi.
  //
  // ⚠️ E dal 17/08 il database respinge anche un importo più basso delle
  // note di credito già scalate: si pagherebbe un numero negativo.
  const correggi = async (id, patch) => {
    setError("");
    setErroreRiga(null);
    try {
      await updateSupplierInvoice(id, patch);
      await ricarica();
    } catch (e) {
      // Anche questo rifiuto riguarda una riga precisa: «su questa fattura
      // sono scalate note per X, portandola a Y si pagherebbe un negativo».
      setErroreRiga({ id, messaggio: e.message });
    }
  };

  // La via di ritorno di «Segna pagata». Senza, una fattura segnata
  // pagata per sbaglio resterebbe pagata per sempre: l'uscita in prima
  // nota la rende non cancellabile, ed è giusto — ma un rifiuto senza
  // gesto di uscita è un vicolo cieco.
  const handleAnnullaPagamento = async (id) => {
    setError("");
    try {
      await annullaPagamentoFattura(id);
      await ricarica();
    } catch (e) {
      setError(e.message);
    }
  };

  const salvaNota = async (inv, dati) => {
    setError("");
    try {
      await registraNotaCredito({
        entityId: inv.entity_id,
        supplierId: inv.supplier_id,
        fatturaId: inv.id,
        ...dati,
      });
      setNotaPerId(null);
      await ricarica();
    } catch (e) {
      setError(e.message);
    }
  };

  // ⚠️ Togliere una nota fa RISALIRE il «da pagare» di quella fattura, e va
  // detto in tutti e due i momenti: prima con una conferma che nomina la
  // cifra, dopo con la frase che il database restituisce (quale fattura
  // torna a quanto). Senza, un numero cambierebbe da solo — la stessa cosa
  // che il 17/08 abbiamo dovuto spiegare per il saldo di cassa.
  const togliNota = async (notaId, fatturaId) => {
    setError("");
    setAvviso("");
    setErroreRiga(null);
    try {
      const detto = await eliminaNotaCredito(notaId);
      await ricarica();
      // ⚠️ E SE IL MODULO DEL PAGAMENTO È APERTO, SI RICARICA (difetto n. 4
      // del collaudo): continuava a dire «usciranno 170,00 · nota già
      // scalata 25,69» quando la nota non c'era più. Un pezzo di schermata
      // che promette un importo che un altro pezzo ha appena cambiato.
      //
      // ⚠️ Si ricarica quello che è cambiato SUL SERVER — l'anteprima e i
      // crediti proponibili — e non quello che l'utente stava scegliendo:
      // le note spuntate restano, meno quelle che non esistono più (trappola
      // del 12/08).
      if (payingId) await ricaricaAnteprima(payingId, (scelte) => scelte.filter((x) => x !== notaId));
      if (typeof detto === "string" && detto) setAvviso(detto);
    } catch (e) {
      setErroreRiga({ id: fatturaId, messaggio: e.message });
    }
  };

  const collega = async (documentId, invoiceId) => {
    setError("");
    try {
      await collegaDocumentoAFattura(documentId, invoiceId);
      setDocumenti(await listDocuments());
      await ricarica();
    } catch (e) {
      setError(e.message);
    }
  };

  // ⚠️ I tre numeri insieme, sempre: «fattura 250 · nota −40 · da pagare
  // 210». Mostrare solo il terzo farebbe sembrare che manchino 40 euro;
  // mostrare solo il primo è il difetto che il n. 8 chiude.
  const RigaNote = ({ inv }) =>
    Number(inv.note_scalate ?? 0) > 0 ? (
      <div className="mt-2 testo-sala bg-b58-gold/10 rounded px-2 py-1.5">
        <span className="text-b58-charcoal-soft">Fattura {formatEUR(inv.amount)}</span>
        {(inv.utilizzi ?? []).map((u) => (
          <span key={u.id} className="text-b58-charcoal-soft">
            {" · nota "}
            {u.nota?.numero ? `${u.nota.numero} ` : ""}
            <strong className="text-b58-terracotta-dark-testo">−{formatEUR(u.importo)}</strong>
            {inv.status !== "pagata" && (
              <span className="ml-1 inline-block align-middle">
                <ConfermaDistruttiva
                  etichetta="togli"
                  domanda={`Togliendo la nota ${u.nota?.numero ?? "senza numero"} questa fattura torna a ${formatEUR(
                    inv.amount
                  )} meno le altre note: il «da pagare» risale di ${formatEUR(u.importo)}. Procedo?`}
                  etichettaConferma="Sì, togli la nota"
                    onConferma={() => togliNota(u.nota.id, inv.id)}
                />
              </span>
            )}
          </span>
        ))}
        <span className="text-b58-charcoal">
          {" · "}
          {inv.status === "pagata" ? "pagati " : "da pagare "}
          <strong>{formatEUR(inv.da_pagare)}</strong>
        </span>
      </div>
    ) : null;

  // 🔴 IL CREDITO DOVE SERVE (29/08/2026, decisione di Alessio). Stava in
  // un riquadro in cima che elencava i crediti fornitore per fornitore, e
  // chiedeva a chi legge di tenerselo a mente fino alla fattura giusta.
  // Adesso lo dice la fattura stessa, al momento di pagarla.
  // ⚠️ E dice che si consuma TUTTO alla prima che paghi: Alessio ha
  // scartato l'altra strada — mostrarlo solo sulla piu' vecchia — perche'
  // quella nasconde il credito su tutte le altre.
  const RigaCredito = ({ inv }) => {
    if (inv.status === "pagata") return null;
    const suo = crediti.find(
      (c) => c.supplier_id === inv.supplier_id && Number(c.residuo) > 0
    );
    if (!suo) return null;
    return (
      <div className="mt-2 testo-sala bg-b58-sage/15 rounded px-2 py-1.5 text-b58-charcoal-soft">
        <strong className="text-b58-charcoal">{formatEUR(suo.residuo)}</strong> di credito con questo
        fornitore — si consuma tutto alla prima fattura che paghi.
        <Didascalia etichetta="Da dove viene">
          Sono note di credito arrivate dopo che la fattura era già pagata: quello storno
          non si poteva scalare da lì, quindi resta a credito e si usa sulla fattura
          successiva dello stesso fornitore.
        </Didascalia>
      </div>
    );
  };

  // Apre il file di un documento collegato (l'XML della fattura, un DDT…).
  const apriDocumento = async (d, fatturaId) => {
    setErroreRiga(null);
    // ⚠️ Safari su iPhone blocca una finestra aperta DOPO un'attesa: si apre
    // subito, vuota, e dopo si punta al file. Se non si lascia aprire
    // (null) si torna al modo di prima.
    const finestra = window.open("", "_blank");
    if (finestra) finestra.opener = null;
    try {
      const url = await getDocumentUrl(d.storage_path);
      if (finestra) finestra.location.href = url;
      else window.open(url, "_blank", "noopener");
    } catch (e) {
      finestra?.close();
      setErroreRiga({ id: fatturaId, messaggio: `Non riesco ad aprire il file: ${e.message}` });
    }
  };

  const RigaDocumenti = ({ inv }) => {
    // 🔴 LA REGOLA STA IN UN POSTO SOLO — 21/09/2026. Era questa riga, e da
    //    qui non la poteva provare nessuna prova: decide se un DDT si possa
    //    agganciare alla fattura che documenta, e sbagliava **in silenzio**
    //    (un elenco vuoto, non un errore). Vedi `documentiCollegabili.js`.
    const liberi = documentiCollegabili(documenti, inv);
    const muti = senzaSocieta(documenti);
    return (
      <div className="mt-2 pt-2 border-t border-b58-charcoal/10">
        {(inv.documenti ?? []).length > 0 ? (
          <p className="testo-sala text-b58-charcoal-soft">
            Documenti collegati:{" "}
            {inv.documenti.map((d, i) => (
              <span key={d.id}>
                {i > 0 && " · "}
                {d.storage_path ? (
                  <button
                    type="button"
                    onClick={() => apriDocumento(d, inv.id)}
                    className="underline text-b58-terracotta-testo"
                  >
                    {d.title}
                  </button>
                ) : (
                  d.title
                )}
              </span>
            ))}
          </p>
        ) : (
          <p className="testo-sala text-b58-charcoal-soft/60">Nessun documento collegato.</p>
        )}
        {docPerId === inv.id && (
          <div className="mt-2">
            {liberi.length === 0 ? (
              /* ⚠️ «Non ce n'è nessuno» e «ce ne sono, ma non si sa di chi»
                 sono due fatti diversi, e il secondo ha un rimedio. Prima
                 dicevano la stessa frase, e chi la leggeva andava a
                 archiviare un documento che nell'Archivio c'era già. */
              <p className="testo-sala text-b58-charcoal-soft/70">
                Nessun documento libero di questa società nell&apos;Archivio: il DDT va prima
                archiviato lì.
                {muti > 0 && (
                  <>
                    {" "}
                    <span data-documenti-muti className="text-b58-charcoal-soft">
                      Nell&apos;Archivio ce ne {muti === 1 ? "è 1 libero" : `sono ${muti} liberi`} senza
                      società: apri{muti === 1 ? "lo" : "li"} e scegli la società per poter
                      collegare.
                    </span>
                  </>
                )}
              </p>
            ) : (
              <select
                defaultValue=""
                onChange={(e) => e.target.value && collega(e.target.value, inv.id)}
                className={inputClass}
              >
                <option value="">Collega un documento dell&apos;Archivio…</option>
                {liberi.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                    {d.document_date ? ` — ${formatDate(d.document_date)}` : ""}
                  </option>
                ))}
              </select>
            )}
            <p className="testo-sala text-b58-charcoal-soft mt-1">
              ⚠️ Un collegamento non cambia nessun conto: quello che cambia i soldi è la
              nota di credito, col pulsante accanto.
            </p>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return <p className="testo-sala text-b58-charcoal-soft max-w-4xl mx-auto">Caricamento…</p>;
  }

  return (
    <div className="testo-sala max-w-4xl mx-auto pb-16">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <h1 className="font-display text-2xl md:text-3xl text-b58-charcoal">
            Fatture Fornitori
            <Didascalia>
              Le fatture si inseriscono a mano o dal file della fattura elettronica: il collegamento automatico con Fatture in
              Cloud non è ancora acceso. Registrare un pagamento scrive l&apos;uscita in
              prima nota, quindi il costo non finisce contato due volte.
            </Didascalia>
          </h1>
          {/* La porta della fattura elettronica (24/10/2026): il file che
              arriva dallo SDI si legge invece di ricopiarlo. */}
          <Link
            to="/fatture-fornitori/da-file"
            className="tocco-bottone inline-flex items-center mt-2 rounded-lg border border-b58-charcoal/15 bg-b58-campo testo-sala px-3 py-1.5 text-b58-charcoal"
          >
            Carica una fattura elettronica
          </Link>
        </div>
        {/* 🔴 A SINISTRA SUL TELEFONO, A DESTRA SUL COMPUTER (30/08,
            richiesta di Alessio guardando la schermata dal cellulare: *«mi
            sembrano storte»*).
            ⚠️ Sul computer questo blocco sta sul **bordo destro** accanto al
            titolo, e allineato a destra è giusto — un importo che finisce sul
            margine si legge in colonna. Sul telefono invece va **sotto** il
            titolo, a tutta larghezza: lì «a destra» vuol dire staccato dal
            testo che lo spiega, e le tre righe sembrano non appartenersi.
            ⚠️ È la stessa forma della regola del 25/08 — *blocchetti sul
            telefono, tabella sul computer* — applicata a un allineamento
            invece che a una tabella: la forma segue lo schermo, il dato no. */}
        <div className="text-left md:text-right">
          {totaliPerSocieta.length === 0 ? (
            <>
              <div className="text-2xl text-b58-charcoal font-medium">{formatEUR(0)}</div>
              <div className="testo-sala text-b58-charcoal-soft">niente da pagare</div>
            </>
          ) : (
            totaliPerSocieta.map((r) => (
              <div key={r.nome} className="mb-1 last:mb-0">
                <div className="text-2xl text-b58-charcoal font-medium">{formatEUR(r.totale)}</div>
                <div className="testo-sala text-b58-charcoal-soft">
                  da pagare — {r.nome} ({r.quante})
                </div>
                {r.scalato > 0 && (
                  <div className="testo-sala text-b58-charcoal-soft/70">
                    già al netto di {formatEUR(r.scalato)} di note di credito
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* 🔴 IL RIQUADRO «CREDITI DA USARE» E' USCITO DA QUI (29/08/2026,
          decisione di Alessio). Stava in cima, elencava i crediti fornitore
          per fornitore, e chiedeva a chi legge di tenerli a mente fino a
          quando fosse arrivato in fondo alla fattura giusta.
          ⚠️ Adesso il credito si dice DENTRO il riquadro di ogni fattura di
          quel fornitore, dove serve: al momento di pagare. E dice anche che
          si consuma tutto alla prima fattura che paghi — Alessio ha scartato
          l'altra strada, «mostrarlo solo sulla piu' vecchia».
          ⚠️ Il totale dei crediti NON e' sparito: resta nella riga sotto il
          numero grosso, dov'era gia' («gia' al netto di … di note di
          credito»). */}

      {error && (
        <p className="testo-sala text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 mb-4">
          {error}
        </p>
      )}

      {avviso && (
        <p
          role="status"
          className="testo-sala text-b58-charcoal bg-b58-gold/15 rounded-lg px-3 py-2 mb-4 flex items-start justify-between gap-3"
        >
          <span>{avviso}</span>
          <button
            type="button"
            onClick={() => setAvviso("")}
            className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-charcoal shrink-0"
          >
            ho capito
          </button>
        </p>
      )}

      {entities && !nuovaAperta && (
        <button
          type="button"
          onClick={() => setNuovaAperta(true)}
          className="tocco-bottone rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark transition-colors text-b58-charcoal testo-sala px-4  mb-4"
        >
          {/* 🔴 SI CHIAMAVA «+ Registra una fattura a mano» (29/08/2026).
              Alessio, che questo gestionale se l'e' fatto costruire, l'ha
              letto come «emetti una fattura a un fornitore» e ha chiesto se
              avrebbe mai dovuto farlo. Se lo fraintende lui, lo fraintende
              chiunque: «ricevuta» dice da che parte arriva il documento. */}
          + Aggiungi una fattura ricevuta
        </button>
      )}

      {entities && nuovaAperta && (
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-display testo-sala-grande text-b58-charcoal">Nuova fattura</h2>
          <button
            type="button"
            onClick={() => setNuovaAperta(false)}
            className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-charcoal"
          >
            Chiudi
          </button>
        </div>
        <div className="bg-b58-campo rounded-lg border border-b58-charcoal/10 p-3 mb-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
            <select
              value={form.entity_id}
              onChange={(e) => handleEntityChange(e.target.value)}
              className={inputClass}
            >
              <option value={entities.srls.id}>{entities.srls.name}</option>
              {entities.agricola && <option value={entities.agricola.id}>{entities.agricola.name}</option>}
            </select>
            <select
              value={form.supplier_id}
              onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
              className={inputClass}
            >
              <option value="">Fornitore…</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            {/* 🔴 L'AVVISO SUL REGIME DI ESONERO (29/08/2026). Chi e' in
                esonero non emette fattura: il documento lo deve fare
                Alessio, e senza un promemoria qui si arriva a fine anno con
                venti autofatture mancanti — l'assenza di un documento non
                produce nessun segnale da sola.
                ⚠️ Compare SOLO quando la risposta e' si'. Sul «non gliel'ho
                chiesto» tace, perche' il gestionale non sa: un avviso messo
                nel dubbio si impara a ignorare, e allora non avvisa piu'
                nemmeno quando serve. */}
            {suppliers.find((s) => s.id === form.supplier_id)?.regime_esonero === true && (
              <p className="testo-sala text-b58-terracotta-dark-testo sm:col-span-2">
                ⚠️ Questo fornitore è in regime di esonero: l&apos;autofattura la devi emettere tu.
                Il gestionale non la emette — passa da Fatture in Cloud.
              </p>
            )}
            <input
              value={form.invoice_number}
              onChange={(e) => setForm((f) => ({ ...f, invoice_number: e.target.value }))}
              placeholder="Numero fattura (opz.)"
              className={inputClass}
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              placeholder="Importo €"
              className={inputClass}
            />
          </div>
          {/* 🔴 SPEC-0010, 11/09/2026 — misurato col telefono: nella griglia a
              due colonne ogni data aveva 138 punti e ne chiedeva 181 (217 a
              64 punti per cm). Adesso le date hanno la loro larghezza
              (`campo-data`) e vanno a capo intere; i due campi di testo si
              dividono lo spazio che resta. Regola in index.css. */}
          <div className="riga-campi mb-2">
            <div>
              <label className="block testo-sala text-b58-charcoal-soft mb-1">Data fattura</label>
              <input
                type="date"
                value={form.invoice_date}
                onChange={(e) => setForm((f) => ({ ...f, invoice_date: e.target.value }))}
                className={`${inputClass} campo-data`}
              />
            </div>
            <div>
              <label className="block testo-sala text-b58-charcoal-soft mb-1">Scadenza (opz.)</label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
                className={`${inputClass} campo-data`}
              />
            </div>
            <input
              value={form.document_reference}
              onChange={(e) => setForm((f) => ({ ...f, document_reference: e.target.value }))}
              placeholder="Rif. documento (opz.)"
              className={`${inputClass} cella-larga self-end`}
            />
            <input
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="Nota (opz.)"
              className={`${inputClass} cella-larga self-end`}
            />
          </div>
          <p className="testo-sala text-b58-charcoal-soft/70 mb-2">
            Con una scadenza, viene creato automaticamente un impegno in Agenda.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving || !form.supplier_id || !form.invoice_date || !form.amount}
              onClick={handleAdd}
              className="tocco-bottone rounded-lg bg-b58-azione text-b58-sul-colore testo-sala px-4  disabled:opacity-60"
            >
              {saving ? "Registro…" : "+ Registra fattura"}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* I FILTRI (n. 9 del collaudo): «con due fatture si vive, con
          duecento no». Governano ENTRAMBE le liste — da pagare e pagate —
          perché cercare «le fatture di Mililli di marzo» non ha niente a
          che vedere con se sono già state pagate.
          ⚠️ Non toccano i totali qui sopra: vedi `ricarica`. */}
      {/* 🔴 SPEC-0010, 11/09/2026 — la barra andava a capo «dove capita»:
          misurato sul telefono, «Dal» da solo su una riga e «Al» con «Togli i
          filtri» accanto; a 64 punti per cm tutto uno sotto l'altro. Ora il
          fornitore prende la riga, le due date hanno la loro larghezza, e
          «Togli i filtri» sul telefono sta su una riga sua, allineato ai
          campi; da 640 punti in su resta in fondo alla riga. */}
      <div className="rounded-xl bg-b58-campo ring-1 ring-b58-charcoal/10 p-4 mb-4 riga-campi">
        <div className="cella-larga">
          <label className={labelClass}>Fornitore</label>
          <select
            value={filtri.supplierId}
            onChange={(e) => cambiaFiltro({ supplierId: e.target.value })}
            className={inputClass}
          >
            <option value="">Tutti</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Dal (data fattura)</label>
          <input
            type="date"
            value={filtri.dal}
            onChange={(e) => cambiaFiltro({ dal: e.target.value })}
            className={`${inputClass} campo-data`}
          />
        </div>
        <div>
          <label className={labelClass}>Al</label>
          <input
            type="date"
            value={filtri.al}
            onChange={(e) => cambiaFiltro({ al: e.target.value })}
            className={`${inputClass} campo-data`}
          />
        </div>
        {filtroAttivo && (
          <div className="riga-campi-gesti">
            <button
              type="button"
              onClick={() => cambiaFiltro({ supplierId: "", dal: "", al: "" })}
              className="tocco-campo inline-flex items-center testo-sala text-b58-terracotta-testo hover:text-b58-terracotta-dark-testo"
            >
              Togli i filtri
            </button>
          </div>
        )}
      </div>

      {/* L'interruttore e l'ordine. ⚠️ Il conto sta sull'etichetta: senza,
          per sapere quante sono bisogna aprire la sezione — e chi apre
          «Pagate» per contarle ha perso di vista quelle da pagare. */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => setSezione("da_pagare")}
          className={`tocco-bottone rounded-lg px-4 testo-sala-grande ${
            sezione === "da_pagare"
              ? "bg-b58-inverso text-b58-sul-colore"
              : "border border-b58-charcoal/20 text-b58-charcoal-soft"
          }`}
        >
          Da pagare ({tutteDaPagare.length})
        </button>
        <button
          type="button"
          onClick={() => setSezione("pagate")}
          className={`tocco-bottone rounded-lg px-4 testo-sala-grande ${
            sezione === "pagate"
              ? "bg-b58-inverso text-b58-sul-colore"
              : "border border-b58-charcoal/20 text-b58-charcoal-soft"
          }`}
        >
          Pagate ({pagate.quante})
        </button>
        <select
          value={ordine}
          onChange={(e) => setOrdine(e.target.value)}
          className="tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 testo-sala-grande text-b58-charcoal"
          aria-label="Come ordinare"
        >
          <option value="scadenza">Ordina: scadenza</option>
          <option value="importo">Ordina: importo</option>
          <option value="fornitore">Ordina: fornitore</option>
          <option value="data">Ordina: data della fattura</option>
        </select>
      </div>

      {sezione === "da_pagare" && (
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
        <h2 className="font-display testo-sala-grande text-b58-charcoal mb-1">Da pagare</h2>
        {/* ⚠️ Con un filtro attivo l'elenco è parziale e i totali no: senza
            dirlo, un elenco corto accanto a un totale grande sembra un
            errore di somma. */}
        {/* Stesso caso sul «da pagare»: con l'elenco vuoto il conteggio non
            aggiunge niente a «Nessuna fattura da pagare». ⚠️ Col filtro
            attivo pero' RESTA anche a zero, e non e' un'incoerenza: «0 di 11
            da pagare» dice che le altre undici ci sono e le sta nascondendo
            il filtro — senza, un elenco vuoto sembrerebbe un debito
            azzerato. */}
        {(daPagare.length > 0 || filtroAttivo) && (
          <p className="testo-sala text-b58-charcoal-soft/70 mb-4">
            {filtroAttivo
              ? `${daPagare.length} di ${tutteDaPagare.length} da pagare — i totali in alto restano quelli interi.`
              : `Tutte e ${tutteDaPagare.length}.`}
          </p>
        )}
        {daPagare.length === 0 ? (
          <p className="testo-sala text-b58-charcoal-soft/60">Nessuna fattura da pagare.</p>
        ) : (
          <ul className="space-y-2">
            {ordinate(daPagare).map((inv) => {
              const urgency = dueUrgency(inv.due_date);
              return (
                <li key={inv.id} className="bg-b58-campo rounded-lg border border-b58-charcoal/10 p-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <span className="testo-sala text-b58-charcoal font-medium">{inv.supplier.name}</span>
                      {inv.invoice_number && (
                        <span className="testo-sala text-b58-charcoal-soft ml-1.5">#{inv.invoice_number}</span>
                      )}
                      <div className="testo-sala text-b58-charcoal-soft">
                        {/* Di chi è questa fattura: senza, i due totali qui
                            sopra non si possono ricontrollare riga per riga. */}
                        {inv.entity?.name && <>{inv.entity.name} · </>}
                        {formatDate(inv.invoice_date)}
                        {inv.due_date && (
                          <span
                            className={
                              urgency === "danger"
                                ? "text-b58-terracotta-dark-testo font-medium"
                                : urgency === "warning"
                                ? "text-b58-gold-dark-testo font-medium"
                                : ""
                            }
                          >
                            {" "}
                            · scade {formatDate(inv.due_date)}
                          </span>
                        )}
                      </div>
                      {inv.note && <p className="testo-sala text-b58-charcoal-soft mt-1">{inv.note}</p>}
                    </div>
                    <div className="gesti-pericolosi">
                      {/* Correggibili finché la fattura non è pagata: dopo,
                          l'importo è uscito dalla cassa. */}
                      <div>
                        <label className={labelClass}>N. fattura</label>
                        <input
                          defaultValue={inv.invoice_number ?? ""}
                          onBlur={(e) =>
                            (e.target.value.trim() || null) !== inv.invoice_number &&
                            correggi(inv.id, { invoice_number: e.target.value.trim() || null })
                          }
                          className="w-28 tocco-campo rounded border border-b58-charcoal/15 px-2 py-1 testo-sala"
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Importo €</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          defaultValue={inv.amount}
                          onBlur={(e) =>
                            Number(e.target.value) !== Number(inv.amount) &&
                            Number(e.target.value) > 0 &&
                            correggi(inv.id, { amount: Number(e.target.value) })
                          }
                          className="w-24 tocco-campo rounded border border-b58-charcoal/15 px-2 py-1 testo-sala text-right font-medium"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setNotaPerId((id) => (id === inv.id ? null : inv.id))}
                        className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-charcoal"
                      >
                        {notaPerId === inv.id ? "Chiudi" : "Nota di credito"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDocPerId((id) => (id === inv.id ? null : inv.id))}
                        className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-charcoal"
                      >
                        Documenti
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          payingId === inv.id ? setPayingId(null) : apriPagamento(inv)
                        }
                        className="tocco-bottone testo-sala text-b58-terracotta-testo hover:text-b58-terracotta-dark-testo"
                      >
                        {/* ⚠️ «LASCIA PERDERE», NON «ANNULLA» (22/08). Qui
                            «Annulla» stava a 1,62 mm da «Rimuovi», che
                            **cancella la fattura**: due parole vicine che
                            in italiano possono voler dire la stessa cosa —
                            e una delle due la cancella davvero. Questa
                            chiude soltanto il modulo del pagamento. */}
                        {payingId === inv.id ? "Lascia perdere" : "Segna pagata"}
                      </button>
                      {/* ⚠️ SPENTO CON LA RAGIONE, non premibile per essere
                          rifiutato (difetto n. 3 del collaudo, 17/08). La
                          schermata sa già che il gesto verrà respinto — la
                          nota è lì, in quella riga — e chiedere «elimino la
                          fattura?» sapendolo è una domanda finta. È la stessa
                          lezione del pulsante «Pronta per carta» del 16/08:
                          meglio spento con la ragione accanto. */}
                      {Number(inv.note_scalate ?? 0) > 0 ? (
                        <span
                          className="testo-sala text-b58-charcoal-soft/60"
                          title="Togli prima la nota di credito"
                        >
                          Rimuovi — non si può: c&apos;è una nota di credito
                        </span>
                      ) : (
                        <ConfermaDistruttiva
                          etichetta="Rimuovi"
                          cosaSparisce={`la fattura ${inv.invoice_number ? `#${inv.invoice_number} ` : ""}di ${inv.supplier.name} da ${formatEUR(inv.amount)}`}
                          onConferma={() => handleDelete(inv.id)}
                        />
                      )}
                    </div>
                  </div>

                  {/* Il rifiuto accanto al gesto: vedi `erroreRiga`. */}
                  {erroreRiga?.id === inv.id && erroreRiga.dove !== "pagamento" && (
                    <p className="mt-2 testo-sala text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded px-2 py-1.5">
                      {erroreRiga.messaggio}
                    </p>
                  )}

                  {/* 🔴 LA SPUNTA «INVESTIMENTO» SULLA FATTURA DA PAGARE (parte 6 del
                      piano, 07/11): con la sua voce, conta come impegnata; quando la
                      paghi, spunta e voce passano da sole al pagamento. Solo per
                      Borgo 58: l'orto non è nel piano. */}
                  {inv.entity_id === entities?.srls?.id && (
                    <div data-prova="investimento-fattura" className="mt-2 flex items-start gap-1">
                      <SpuntaConVoce
                        etichetta="Investimento per il progetto"
                        segnata={Boolean(inv.e_investimento)}
                        onSegna={async (voce) => {
                          await segnaInvestimentoFattura(inv.id, true, voce);
                          setDaPagare((righe) => righe.map((r) => (r.id === inv.id ? { ...r, e_investimento: true } : r)));
                        }}
                        onTogli={async () => {
                          await segnaInvestimentoFattura(inv.id, false);
                          setDaPagare((righe) => righe.map((r) => (r.id === inv.id ? { ...r, e_investimento: false } : r)));
                        }}
                      >
                        <span>Investimento per il progetto</span>
                      </SpuntaConVoce>
                      {/* La spiegazione fuori dall'etichetta: un pulsante dentro un'etichetta non va (revisione del 07/11). */}
                          <Didascalia etichetta="Cosa vuol dire «investimento» su una fattura">
                            Spunta quando la fattura è una spesa per <strong>mettere in piedi il locale</strong>,
                            e scegli la voce del piano: finché non la paghi conta come «da pagare» su quella voce.
                            Quando la paghi, la spunta e la voce passano da sole al pagamento.
                            <br />
                            Togliendo la spunta, la fattura esce anche dal piano.
                          </Didascalia>
                    </div>
                  )}
                  <RigaNote inv={inv} />
                  <RigaCredito inv={inv} />
                  {(docPerId === inv.id || (inv.documenti ?? []).length > 0) && (
                    <RigaDocumenti inv={inv} />
                  )}
                  {notaPerId === inv.id && (
                    <FormNotaCredito
                      fattura={inv}
                      onSalva={(dati) => salvaNota(inv, dati)}
                      onAnnulla={() => setNotaPerId(null)}
                    />
                  )}

                  {payingId === inv.id && (
                    <div className="mt-3 pt-3 border-t border-b58-charcoal/10">
                      <div className="flex flex-wrap gap-2 items-end">
                        <div className="w-36">
                          <label className={labelClass} htmlFor={`come-paghi-${inv.id}`}>Come paghi</label>
                          <select
                            id={`come-paghi-${inv.id}`}
                            value={paymentMethod}
                            onChange={(e) => cambiaComePaghi(inv.id, e.target.value)}
                            className={inputClass}
                          >
                            {PAYMENT_METHODS.map((p) => (
                              <option key={p.value} value={p.value}>{p.label}</option>
                            ))}
                            {/* ⚠️ Fuori da PAYMENT_METHODS, apposta: non è un
                                modo di pagare della società ma i soldi di
                                Alessio, e il database scrive «anticipo» da
                                solo. Solo per le società: la tasca non anticipa. */}
                            {(inv.entity_id === entities?.srls?.id || inv.entity_id === entities?.agricola?.id) && (
                              <option value={SCELTA_HO_PAGATO_IO}>Ho pagato io</option>
                            )}
                            <option value={SCELTA_A_RATE}>Pagata a rate (es. Klarna)</option>
                          </select>
                        </div>
                        {hoPagatoIo && (
                          <>
                            <div className="w-44">
                              <label className={labelClass} htmlFor={`fondi-${inv.id}`}>Con che soldi</label>
                              <SceltaFondi
                                id={`fondi-${inv.id}`}
                                valore={fondi}
                                onCambia={setFondi}
                                className={inputClass}
                              />
                            </div>
                            {motivi?.length > 0 && (
                              <div className="w-48">
                                <label className={labelClass} htmlFor={`motivo-${inv.id}`}>Motivo</label>
                                <select
                                  id={`motivo-${inv.id}`}
                                  value={motivoId}
                                  onChange={(e) => setMotivoId(e.target.value)}
                                  className={inputClass}
                                >
                                  {motivi.map((t) => (
                                    <option key={t.id} value={t.id}>{t.etichetta}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </>
                        )}
                        {/* ⚠️ Il giorno in cui i soldi ESCONO, non quello in
                            cui registri (17/08). Con un assegno a 30 giorni
                            le due date sono diverse, e prima la cassa
                            scendeva un mese prima del dovuto. */}
                        {!aRate && (
                        <div>
                          <label className={labelClass}>{hoPagatoIo ? "Quando hai pagato" : "Quando escono i soldi"}</label>
                          <input
                            type="date"
                            value={dataUscita}
                            max={hoPagatoIo ? oggiLocale() : undefined}
                            onChange={(e) => setDataUscita(e.target.value)}
                            className={`${inputClass} campo-data`}
                          />
                        </div>
                        )}
                        {pagamentoSecco && (
                        <div className="w-44">
                          <label className={labelClass}>
                            {paymentMethod === "assegno" ? "N. assegno" : "Riferimento"}
                          </label>
                          <input
                            value={riferimento}
                            onChange={(e) => setRiferimento(e.target.value)}
                            placeholder={paymentMethod === "assegno" ? "es. 0004521" : "es. bonifico 12/03"}
                            className={inputClass}
                          />
                        </div>
                        )}
                        <button
                          type="button"
                          disabled={
                            paying ||
                            (!aRate && !dataUscita) ||
                            (aRate && !datiRate.ok) ||
                            (hoPagatoIo && (!motivoId || !(importoDaAnticipare(inv) > 0) || dataUscita > oggiLocale()))
                          }
                          onClick={() => handlePay(inv.id)}
                          className="tocco-bottone come-campo rounded-lg bg-b58-azione text-b58-sul-colore testo-sala px-4  disabled:opacity-60"
                        >
                          {paying ? "Confermo…" : hoPagatoIo ? "Registra «Ho pagato io»" : aRate ? "Registra il pagamento a rate" : "Conferma pagamento"}
                        </button>
                      </div>

                      {/* 🔴 Il rifiuto del pagamento QUI, sotto il pulsante (13/11). */}
                      <ErroreDelGesto
                        messaggio={erroreRiga?.id === inv.id && erroreRiga.dove === "pagamento" ? erroreRiga.messaggio : ""}
                        className="mt-2"
                      />

                      {aRate && (
                        <PagamentoARate
                          key={inv.id}
                          idBase={`rate-${inv.id}`}
                          dovuto={Number(anteprima?.netto ?? 0)}
                          dataIniziale={dataUscita}
                          onCambia={setDatiRate}
                          inputClass={inputClass}
                          labelClass={labelClass}
                        />
                      )}

                      {hoPagatoIo && (
                        <div data-prova="ho-pagato-io-fattura" className="mt-2 space-y-2">
                          <p className="testo-sala text-b58-charcoal">
                            Hai pagato tu <strong>{formatEUR(importoDaAnticipare(inv))}</strong>, quanto resta
                            da pagare di questa fattura: la società te li deve.
                          </p>
                          <FraseAnticipoPagaFattura />
                          <AvvisoContoPersonale fondi={fondi} />
                          {dataUscita > oggiLocale() && (
                            <p className="testo-sala text-b58-terracotta-dark-testo" data-prova="ho-pagato-io-data-futura">
                              Hai pagato tu: la data non può essere nel futuro.
                            </p>
                          )}
                          {/* Senza un motivo la nota non si scrive: i motivi li
                              crei in Cassa, come le causali. */}
                          {motivi?.length === 0 && (
                            <p className="testo-sala text-b58-terracotta-dark-testo" data-prova="ho-pagato-io-senza-motivi">
                              Prima serve almeno un <strong>motivo</strong>: crealo in{" "}
                              <Link to="/cassa/personale" className="underline">Cassa → Ho messo di tasca mia</Link>.
                            </p>
                          )}
                        </div>
                      )}

                      {/* I CREDITI PROPOSTI. ⚠️ Il numero accanto a ogni
                          nota e quello del netto arrivano dal database:
                          due crediti da 30 su una fattura da 40 si
                          applicano per 40 in tutto, e una somma fatta qui
                          direbbe 60 — cioè mentirebbe proprio mentre uno
                          guarda prima di confermare. */}
                      {/* ⚠️ Con «Ho pagato io» i crediti non si usano: l'anticipo
                          vale quanto resta da pagare, e il credito resta lì per
                          la prossima fattura. Anche «Usciranno …» non vale: dalla
                          cassa non esce niente. */}
                      {pagamentoSecco && creditiFattura.length > 0 && (
                        <div className="mt-3 bg-b58-sage/15 rounded-lg p-3">
                          <p className="testo-sala text-b58-charcoal mb-1.5">
                            Hai un credito con {inv.supplier.name}: lo usi su questa fattura?
                          </p>
                          {creditiFattura.map((c) => (
                            <label key={c.nota_id} className="tocco-campo flex items-center gap-2 testo-sala py-0.5">
                              <input
                                type="checkbox"
                                checked={noteScelte.includes(c.nota_id)}
                                onChange={() => cambiaCredito(inv.id, c.nota_id)}
                              />
                              <span>
                                {c.numero ? `${c.numero} ` : "nota senza numero "}
                                del {formatDate(c.data)} — restano {formatEUR(c.residuo)}, qui se ne
                                possono usare <strong>{formatEUR(c.usabile)}</strong>
                              </span>
                            </label>
                          ))}
                        </div>
                      )}

                      {pagamentoSecco && anteprima && (
                        <p className="testo-sala text-b58-charcoal mt-2">
                          Usciranno <strong>{formatEUR(anteprima.netto)}</strong>
                          {Number(anteprima.gia_scalato) > 0 && (
                            <> · nota già scalata {formatEUR(anteprima.gia_scalato)}</>
                          )}
                          {Number(anteprima.scalato_ora) > 0 && (
                            <> · credito usato adesso {formatEUR(anteprima.scalato_ora)}</>
                          )}
                          {" · fattura "}
                          {formatEUR(anteprima.lordo)}
                          {Number(anteprima.netto) === 0 && (
                            <>
                              {" — "}
                              coperta per intero: non uscirà nessun euro, e in prima nota non ci sarà
                              nessuna riga.
                            </>
                          )}
                        </p>
                      )}

                      {/* ⚠️ Le due avvertenze sono INFORMAZIONE, non
                          divieti: il database non rifiuta nessuna delle due
                          date, perché entrambe sono cose vere — prima è un
                          acconto, dopo è un assegno postdatato. Dirlo qui
                          serve a distinguere il caso voluto dal giorno
                          digitato male. */}
                      {pagamentoSecco && dataUscita > oggiLocale() && (
                        <p className="testo-sala text-b58-charcoal-soft mt-2">
                          I soldi escono il {formatDate(dataUscita)}: fino a quel giorno l&apos;uscita
                          resta in prima nota e <strong>non abbassa il saldo</strong> — la trovi fra le
                          uscite attese in «Ce la faccio?».
                        </p>
                      )}
                      {!aRate && dataUscita && dataUscita < inv.invoice_date && (
                        <p className="testo-sala text-b58-gold-dark-testo mt-2">
                          Escono <strong>prima</strong> della data della fattura
                          ({formatDate(inv.invoice_date)}): è un acconto? Se invece hai sbagliato il
                          giorno, correggilo — in prima nota resterebbe così.
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      )}

      {sezione === "pagate" && (
        <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6">
          <h2 className="font-display testo-sala-grande text-b58-charcoal mb-1">Pagate di recente</h2>
          {/* 🔴 IL CASO VUOTO SI DICE (29/08/2026): a marzo sara' il primo
              giorno, e una sezione che sparisce quando e' vuota lascia chi
              la cerca a chiedersi se l'ha sognata. */}
          {pagate.righe.length === 0 && (
            <p className="testo-sala text-b58-charcoal-soft/60">
              Nessuna fattura pagata{filtroAttivo ? " fra quelle che corrispondono ai filtri" : " ancora"}.
            </p>
          )}
          {/* Il taglio si dichiara: un elenco tagliato in silenzio sembra
              completo, ed è la stessa forma dello zero al posto del buco. */}
          {/* 🔴 «TUTTE E 0» (trovato guardando, il 29/08). Con un filtro che
              non pesca niente questa riga diceva «Tutte e 0 che
              corrispondono ai filtri» — e stava SOTTO un «Nessuna fattura
              pagata» che diceva gia' la stessa cosa, in italiano.
              ⚠️ A marzo sara' il primo giorno del locale, e questa
              schermata sara' vuota per settimane: e' proprio lo stato in
              cui verra' guardata di piu'. Un conteggio ha senso quando c'e'
              qualcosa da contare. */}
          {pagate.righe.length > 0 && (
            <p className="testo-sala text-b58-charcoal-soft/70 mb-4">
              {pagate.quante > pagate.righe.length
                ? `Le ultime ${pagate.righe.length} di ${pagate.quante}${filtroAttivo ? " che corrispondono ai filtri" : " pagate in tutto"}.`
                : `Tutte e ${pagate.quante}${filtroAttivo ? " che corrispondono ai filtri" : ""}.`}
            </p>
          )}
          <ul className="space-y-2">
            {ordinate(pagate.righe).map((inv) => (
              <li key={inv.id} className="bg-b58-campo rounded-lg border border-b58-charcoal/10 p-3">
                <div className="testo-sala text-b58-charcoal-soft flex items-center justify-between gap-2 flex-wrap">
                  <span>
                    <span className="text-b58-charcoal">{inv.supplier.name}</span>
                    {inv.invoice_number && ` #${inv.invoice_number}`}
                    {inv.paid_at && ` — ${formatDate(inv.paid_at)}`}
                    {inv.payment_method && ` · ${etichettaPagamento(inv, (m) => labelFor(PAYMENT_METHODS, m))}`}
                  </span>
                  <span className="gesti-pericolosi">
                    <span className="text-b58-charcoal">{formatEUR(inv.da_pagare)}</span>
                    {/* ⚠️ La nota di credito arrivata DOPO il pagamento è
                        il caso che si dimentica, quindi il gesto sta anche
                        qui: diventa un credito col fornitore. */}
                    <button
                      type="button"
                      onClick={() => setNotaPerId((id) => (id === inv.id ? null : inv.id))}
                      className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-charcoal"
                    >
                      {notaPerId === inv.id ? "Chiudi" : "Nota di credito"}
                    </button>
                    {/* 🔴 Pagata con un anticipo tuo: in prima nota NON c'è
                        nessuna uscita da togliere, e «Annulla il pagamento»
                        la rimetterebbe da pagare con la nota ancora
                        attaccata (pagabile due volte). Il database lo
                        rifiuta; qui si indica la strada giusta. */}
                    {eFatturaPagataConAnticipo(inv) ? (
                      <span className="testo-sala text-b58-charcoal-soft" data-prova="anticipo-niente-annulla">
                        Per riaprirla elimina l&apos;anticipo in Cassa
                      </span>
                    ) : (
                      /* Toglie un'uscita vera dalla prima nota: conferma. */
                      <ConfermaDistruttiva
                        etichetta="Annulla il pagamento"
                        domanda={`Tolgo dalla prima nota l'uscita di ${formatEUR(inv.da_pagare)} e rimetto la fattura fra quelle da pagare?`}
                        etichettaConferma="Sì, annulla"
                        onConferma={() => handleAnnullaPagamento(inv.id)}
                      />
                    )}
                  </span>
                </div>
                <RigaNote inv={inv} />
                {notaPerId === inv.id && (
                  <FormNotaCredito
                    fattura={inv}
                    onSalva={(dati) => salvaNota(inv, dati)}
                    onAnnulla={() => setNotaPerId(null)}
                  />
                )}
              </li>
            ))}
          </ul>
          <p className="testo-sala text-b58-charcoal-soft/70 mt-3">
            Una fattura pagata non si può rimuovere: in prima nota c&apos;è l&apos;uscita che
            la registra. Annullando il pagamento l&apos;uscita sparisce, la fattura torna
            fra quelle da pagare e l&apos;impegno in Agenda si riapre — e i crediti che avevi usato su di lei
            tornano disponibili.
          </p>
        </div>
      )}
    </div>
  );
}
