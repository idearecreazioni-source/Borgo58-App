import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  createCashMovement,
  deleteCashMovement,
  getCashBalance,
  listCashMovements,
  segnaInvestimento,
  spesoDallaTasca,
  listCausali,
} from "../../lib/api/cash";
import { idMovimentiDaCollocare } from "../../lib/api/speseDaCollocare";
import { fraseMovimentoDaCollocare } from "../../lib/calcoli/daCollocare";
import { getEntities } from "../../lib/api/entities";
import {
  CASH_DOCUMENT_TYPES,
  SIMPLIFIED_INVOICE_THRESHOLD,
  formatDate,
  formatEUR,
  labelFor,
  oggiLocale,
  primoDelMeseLocale,
} from "../../lib/constants";
import { downloadCsv } from "../../lib/csv";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import ElencoAdattivo from "../../components/ElencoAdattivo";
import CampoGiornata from "../../components/CampoGiornata";
import { letturaTagliata } from "../../lib/lettureTagliate";
import { useGiornataOperativa } from "../../lib/giornataOperativa";
import { useDaVoce } from "../../lib/daVoce";
import { conCampi } from "../../lib/calcoli/aMano";
import {
  campoDescrizione,
  causaleDaSalvare,
  causaleFissa,
  spaccaturaTasca,
  totaleTasca,
} from "../../lib/calcoli/tasca";
import { StriscaDallaVoce } from "../../components/StriscaDallaVoce";
import Didascalia from "../../components/Didascalia";
import { ScegliVoce, SpuntaConVoce } from "../../components/SceltaVoce";
import { totaliDelPeriodo } from "../../lib/calcoli/totaliPrimaNota";
import { idoneoAInvestimento, ragioneNonIdoneo } from "../../lib/calcoli/investimento";

const today = oggiLocale;

// ⚠️ Una FUNZIONE e non un oggetto (notte del 28/10/2026): l'oggetto si
//    calcolava una volta all'apertura del gestionale, e su un tablet
//    lasciato acceso per giorni la data proposta restava quella di allora.
const emptyFormOggi = () => ({
  direction: "uscita",
  amount: "",
  movement_date: today(),
  causale_id: "",
  mezzo: "cassa",
  tipo_documento: "non_documentato",
  document_reference: "",
  business_purpose: "",
  forager_tax_code: "",
  harvest_region: "",
  is_owner_injection: false,
  // 🔴 NASCE SPENTA, SEMPRE (C11): se Alessio non sceglie, il movimento non
  //    e' un investimento. Nessuna regola prova a indovinarlo dall'importo,
  //    dalla causale o dalle parole della descrizione.
  e_investimento: false,
  note: "",
});

// 🔴 ARRIVATO QUI DA UNA COSA DETTA A VOCE — è l'esempio di Alessio parola
//    per parola: *«se ti dico segna trenta euro pagati al fornitore, mi
//    aspetto che un collegamento mi porti dove si segnano le spese, coi
//    campi noti già compilati, e io aggiungo solo il nome del fornitore che
//    ho omesso»*.
//
// ⚠️ LA MAPPA STA QUI E NON NEL TELAIO COMUNE, ed è l'unico pezzo che non
//    può essere comune: il database restituisce nomi leggibili («importo»,
//    «verso»), questo modulo usa i nomi delle colonne. Una mappa globale
//    sarebbe una seconda definizione di che cosa contiene questo modulo.
//
// ⚠️ E `conCampi` NON SOVRASCRIVE con un vuoto ciò che non è stato detto:
//    la data proposta dalla serata e il mezzo predefinito restano.
const DA_VOCE = {
  verso: "direction",
  importo: "amount",
  data: "movement_date",
  causale: "causale_id",
  mezzo: "mezzo",
  descrizione: "business_purpose",
  note: "note",
};

export default function PrimaNota() {
  const [entities, setEntities] = useState(null);
  const [entityId, setEntityId] = useState("");
  const [movements, setMovements] = useState([]);
  const [balance, setBalance] = useState(null);
  const [causaliEntrata, setCausaliEntrata] = useState([]);
  const [causaliUscita, setCausaliUscita] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // L'errore della rimozione sta SULLA riga, non in cima alla pagina.
  const [erroreRiga, setErroreRiga] = useState(null);
  const [daCollocare, setDaCollocare] = useState(() => new Set());

  const [form, setForm] = useState(emptyFormOggi);
  const [saving, setSaving] = useState(false);
  // 🔴 IL PERIODO PARTE DAL MESE IN CORSO, e prima partiva VUOTO (19/08/2026).
  // Con i campi vuoti questa schermata chiedeva TUTTI i movimenti — e su
  // quell'elenco calcola entrate, uscite e il file da esportare. Il database
  // ne consegna al massimo mille senza dirlo, quindi i due totali e l'export
  // fiscale potevano essere parziali con l'aria di essere completi.
  //
  // ⚠️ Un valore di partenza non basta da solo: chi svuota i campi torna nel
  // caso di prima. Per questo la difesa vera è l'altra — l'export si RIFIUTA
  // se la lettura è tornata tagliata (vedi `handleExport`) — e questa riga
  // serve a non farci arrivare quasi mai.
  const [from, setFrom] = useState(primoDelMeseLocale);
  const [to, setTo] = useState("");

  // 🔴 LA GIORNATA PROPOSTA È LA SERATA, NON «OGGI» (seconda metà della
  // regola delle 5, 19/08). Alle 00:30 col locale aperto `oggiLocale()`
  // propone **domani**: un movimento di stanotte finiva su una giornata in
  // cui il locale non ha ancora aperto, e nessuna riga risultava fuori
  // posto. La data resta correggibile e si vede sotto il campo.
  //
  // ⚠️ Il predefinito del database su `cash_movements.movement_date` resta
  // il **calendario** (decisione di Alessio del 19/08, perimetro stretto):
  // non è una contraddizione, è che quel predefinito si usa solo quando
  // nessuno sceglie — e misurando, tutte e quattro le funzioni che scrivono
  // in prima nota passano una data esplicita, e questa schermata pure.
  const { serata, oraFineSerata } = useGiornataOperativa();
  useEffect(() => {
    if (!serata) return;
    // Non si sovrascrive ciò che l'utente sta scrivendo (trappola del 12/08):
    // si corregge solo la proposta di partenza, se è ancora quella.
    setForm((f) => (f.movement_date === today() ? { ...f, movement_date: serata } : f));
  }, [serata]);

  useEffect(() => {
    Promise.all([getEntities(), listCausali("entrata"), listCausali("uscita")])
      .then(([ent, cin, cout]) => {
        setEntities(ent);
        // 🔴 SI ARRIVA GIA' SUL SOGGETTO CHIESTO (31/08/2026). Da Cassa
        //    «La mia tasca» porta qui con `?soggetto=tasca`: senza, si
        //    arriverebbe su Borgo 58 e bisognerebbe cambiare a mano — ed è
        //    esattamente il gesto in cui si sbaglia, perché una spesa
        //    registrata sul soggetto sbagliato non dà nessun errore.
        const chiesto = searchParams.get("soggetto");
        const scelto =
          (chiesto === "tasca" && ent.tasca) ||
          (chiesto === "agricola" && ent.agricola) ||
          ent.srls;
        setEntityId(scelto.id);
        if (ent.tasca && scelto.id === ent.tasca.id) setDirection("uscita");
        setCausaliEntrata(cin);
        setCausaliUscita(cout);
      })
      .catch((e) => {
        setError(e.message);
        // ⚠️ Senza questa riga il «Caricamento…» restava per sempre (notte del 28/10).
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 🔴 IL CONTO DELLA TASCA, NON IL SUO SALDO (31/08/2026).
  //    La decisione del 30/08 lo dice per esteso: da li' escono soldi e
  //    basta, quindi un saldo sarebbe SEMPRE negativo e si leggerebbe come
  //    un debito. Misurato il 31/08 aprendo la schermata con un'uscita da
  //    40 euro dentro: diceva «Contante in cassa: −40,00 €».
  const [contoTasca, setContoTasca] = useState(null);
  const [searchParams] = useSearchParams();

  // Cambiando date o soggetto in fretta, una lettura vecchia può arrivare dopo la nuova: si scarta.
  // I filtri si leggono da un riferimento: una rilettura dopo un salvataggio non usa quelli del clic.
  const letturaInCorso = useRef(0);
  const filtri = useRef({});
  filtri.current = { entityId, from, to, entities };
  const reload = () => {
    const { entityId, from, to, entities } = filtri.current;
    if (!entityId) return Promise.resolve();
    const mia = ++letturaInCorso.current;
    return Promise.all([
      listCashMovements({ entityId, from: from || undefined, to: to || undefined }),
      getCashBalance(entityId),
      // ⚠️ Si chiede SOLO sulla tasca: la funzione ha il suo portiere e
      //    sugli altri soggetti non avrebbe niente da dire.
      entities?.tasca && entityId === entities.tasca.id
        ? spesoDallaTasca(from || null, to || null)
        : Promise.resolve(null),
    ])
      .then(([mov, bal, conto]) =>
        idMovimentiDaCollocare((mov ?? []).map((m) => m.id)).then((nati) => [mov, bal, conto, nati]),
      )
      .then(([mov, bal, conto, nati]) => {
        if (mia !== letturaInCorso.current) return;
        setDaCollocare(nati);
        setMovements(mov);
        setBalance(bal);
        setContoTasca(conto);
      })
      .catch((e) => {
        if (mia === letturaInCorso.current) throw e;
      })
      // Il «Caricamento…» lo spegne solo la lettura più recente.
      .finally(() => {
        if (mia === letturaInCorso.current) setLoading(false);
      });
  };

  useEffect(() => {
    if (!entityId) return;
    setLoading(true);
    reload().catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId, from, to]);

  // 🔴 ARRIVATO QUI DA UNA COSA DETTA A VOCE — è l'esempio di Alessio parola
  //    per parola: *«se ti dico segna trenta euro pagati al fornitore, mi
  //    aspetto che un collegamento mi porti dove si segnano le spese, coi
  //    campi noti già compilati, e io aggiungo solo il nome del fornitore
  //    che ho omesso»*.
  // ⚠️ La riga di traduzione sta QUI e non nel telaio comune, ed è l'unico
  //    pezzo che non può essere comune: i nomi che il database restituisce
  //    sono leggibili («importo», «verso»), quelli del modulo sono i nomi
  //    delle colonne. Una mappa globale sarebbe una seconda definizione di
  //    che cosa contiene questo modulo.
  // ⚠️ E `?? f.x` in ogni campo: quello che non è stato detto NON si
  //    sovrascrive con un vuoto — la data proposta dalla serata resta.
  const venuto = useDaVoce((c) => setForm((f) => conCampi(f, c, DA_VOCE)));

  // 🔴 LA TASCA (30/08): il contante che Alessio spende di suo per il
  //    progetto, senza documento. Da li' escono soldi e basta.
  // ⚠️ IL DIVIETO NON E' QUI: e' un trigger del database (migrazione
  //    `20260830000012`), perche' una regola nella schermata la aggira
  //    chiunque scriva da un'altra porta. Questa riga serve solo a non
  //    offrire un gesto che verrebbe rifiutato — *un pulsante premibile per
  //    essere respinto e' un vicolo cieco*.
  const inTasca = Boolean(entities?.tasca && entityId === entities.tasca.id);

  // ⚠️ L'elenco si filtra QUI e non in `constants.js`: là è il vocabolario
  //    di tutta la prima nota, e restringerlo per un soggetto lo
  //    restringerebbe per tutti.
  const tipiDocumento = inTasca
    ? CASH_DOCUMENT_TYPES.filter((d) => d.value !== "fattura" && d.value !== "autofattura")
    : CASH_DOCUMENT_TYPES;

  // 🔴 COME SI CHIAMA IL CAMPO DELLA DESCRIZIONE (SPEC-0005, 06/09/2026):
  //    la regola sta in `src/lib/calcoli/tasca.js`, così si prova senza
  //    montare la schermata — e soprattutto si prova che per gli ALTRI
  //    soggetti non cambia niente, che è la metà facile da dimenticare.
  const descrizione = campoDescrizione(inTasca);

  const causaliForDirection = form.direction === "entrata" ? causaliEntrata : causaliUscita;

  // 🔴 L'ETICHETTA «INVESTIMENTO» SI OFFRE SOLO DOVE IL DATABASE LA AMMETTE
  //    (C11, 21/09/2026). La regola sta in `src/lib/calcoli/investimento.js`
  //    e vale sia qui, in creazione, sia sulle righe gia' scritte: non ci
  //    sono due criteri da tenere allineati.
  // ⚠️ Il divieto NON e' questa riga — sono un vincolo `check` e un trigger
  //    della migrazione `20260921000003`. Qui si evita soltanto di offrire un
  //    gesto che verrebbe rifiutato: *un pulsante premibile per essere
  //    respinto e' un vicolo cieco.*
  const causaleScelta = causaliForDirection.find((c) => c.id === form.causale_id);
  const offreInvestimento = idoneoAInvestimento({
    direction: form.direction,
    causale: causaleScelta,
  });

  // Promemoria deterministico (§3.4): scontrino ≤400€ su un'uscita → suggerisci
  // la fattura semplificata per recuperare l'IVA.
  const showSimplifiedInvoiceHint =
    form.direction === "uscita" &&
    form.tipo_documento === "scontrino" &&
    form.amount !== "" &&
    Number(form.amount) <= SIMPLIFIED_INVOICE_THRESHOLD;

  // Acquisto da raccoglitore occasionale (§3.17): CF + regione di raccolta,
  // obbligo dal 01/01/2026 (L.199/2025 c.932).
  const isForager = form.tipo_documento === "documento_raccoglitore_occasionale";

  const inputClass =
    "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
  const labelClass = "block testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft mb-1.5";

  // ⚠️ Passando a «entrata», l'etichetta si spegne: il database la rifiuta
  //    (vincolo `investimento_solo_su_uscita`), e lasciarla accesa
  //    produrrebbe un rifiuto per una scelta fatta PRIMA di cambiare verso —
  //    cioe' un rifiuto che non c'entra col gesto. Stessa cura gia' in piedi
  //    per il verso e il mezzo quando si passa alla tasca.
  // La voce del piano per un movimento nuovo segnato «investimento» (parte 6, 07/11).
  const [voceNuova, setVoceNuova] = useState({ voceId: "", rataId: "" });
  const setDirection = (direction) => {
    setForm((f) => ({ ...f, direction, causale_id: "", is_owner_injection: false, e_investimento: false }));
    setVoceNuova({ voceId: "", rataId: "" });
  };

  const handleAdd = async () => {
    if (!form.amount || Number(form.amount) <= 0) return;
    if (offreInvestimento && form.e_investimento && !voceNuova.voceId) {
      setError("Hai segnato «investimento»: scegli anche la voce del piano a cui va questa spesa.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const chiudendo = venuto.idDaChiudere;
      const movimento = {
        entity_id: entityId,
        direction: form.direction,
        amount: Number(form.amount),
        movement_date: form.movement_date,
        causale_id: causaleDaSalvare(inTasca, form.causale_id),
        mezzo: form.mezzo,
        tipo_documento: form.tipo_documento,
        document_reference: form.document_reference || null,
        business_purpose: form.business_purpose || null,
        forager_tax_code: isForager ? form.forager_tax_code || null : null,
        harvest_region: isForager ? form.harvest_region || null : null,
        // ⚠️ Il versamento titolare conta solo nel saldo della cassa: su un
        //    movimento di banca non ha effetto, quindi non parte mai acceso.
        is_owner_injection: form.direction === "entrata" && form.mezzo === "cassa" ? form.is_owner_injection : false,
        // ⚠️ Mai un `true` su un'entrata, nemmeno se lo stato fosse rimasto
        //    acceso per una strada che non abbiamo previsto: il divieto vero
        //    e' nel database, questa riga evita solo di andarci a sbattere.
        e_investimento: offreInvestimento ? form.e_investimento : false,
        note: form.note || null,
      };
      // 🔴 La cosa detta si chiude NELLA STESSA transazione del movimento
      //    (20261026000002), non con una seconda chiamata dopo: un errore
      //    fra le due lasciava il movimento scritto e la cosa ancora da
      //    fare, e la volta dopo lo stesso movimento entrava due volte.
      await createCashMovement(movimento, { azioneDettataId: chiudendo, ...(movimento.e_investimento ? { voce: voceNuova } : {}) });
      if (chiudendo) venuto.segnaChiusa();
      setForm({ ...emptyFormOggi(), movement_date: form.movement_date, direction: form.direction, mezzo: form.mezzo });
      setVoceNuova({ voceId: "", rataId: "" });
      await reload();
    } catch (e) {
      // Il movimento è scritto ma senza la spunta: il modulo si svuota (se no
      // lo si registrerebbe due volte) e l'errore dice di rimetterla dalla riga.
      setError(e.message);
      if (e.movimentoScritto) {
        if (venuto.idDaChiudere) venuto.segnaChiusa();
        setForm({ ...emptyFormOggi(), movement_date: form.movement_date, direction: form.direction, mezzo: form.mezzo });
        setVoceNuova({ voceId: "", rataId: "" });
        try {
          await reload();
        } catch {
          // l'errore vero è già a schermo
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setErroreRiga(null);
    try {
      await deleteCashMovement(id);
      await reload();
    } catch (e) {
      const frase = fraseMovimentoDaCollocare(e);
      setErroreRiga({ id, testo: frase ?? e.message, daCollocare: Boolean(frase) });
    }
  };

  // 🔴 SI MARCA E SI SMARCA UNA RIGA GIA' SCRITTA, senza cancellarla e
  //    rifarla: rifarla le darebbe un identificativo nuovo, una data di
  //    creazione nuova, e lascerebbe una lapide nel registro delle
  //    cancellazioni per una cosa che non e' stata cancellata.
  //
  // ⚠️ SI AGGIORNA SOLO LA RIGA TOCCATA, mai tutto l'elenco: una
  //    ricarica completa butterebbe via quello che si sta scrivendo nel
  //    modulo sopra — la trappola del 12/08, pagata una volta.
  const [marcando, setMarcando] = useState(null);
  // ⚠️ Dal 07/11 (parte 6 del piano) l'errore lo mostra la spunta stessa,
  //    accanto alla riga: per questo qui si rilancia.
  const handleInvestimento = async (mov, valore, voce = null) => {
    setMarcando(mov.id);
    setError("");
    try {
      const aggiornata = await segnaInvestimento(mov.id, valore, voce);
      setMovements((righe) => righe.map((r) => (r.id === mov.id ? { ...r, ...aggiornata } : r)));
    } finally {
      setMarcando(null);
    }
  };

  const handleExport = () => {
    // 🔴 O COMPLETO PER COSTRUZIONE, O DICHIARATO PARZIALE: non c'è una terza
    // strada su un file che si porta al commercialista. Se il database ha
    // consegnato meno righe di quelle che ci sono, il file NON esce — e la
    // schermata dice perché e cosa fare. Un export che si scarica lo stesso,
    // con un avviso da qualche parte, è un export incompleto che qualcuno
    // aprirà fra sei mesi senza ricordarsi dell'avviso.
    if (letturaTagliata("cash_movements")) {
      setError(
        "Non esporto: il gestionale ha ricevuto solo una parte dei movimenti, " +
          "quindi il file sarebbe incompleto senza sembrarlo. Restringi il periodo e riprova."
      );
      return;
    }
    setError("");
    downloadCsv(`prima_nota${from ? `_${from}` : ""}${to ? `_${to}` : ""}.csv`, movements, [
      { label: "Data", value: (m) => m.movement_date },
      { label: "Direzione", value: (m) => m.direction },
      { label: "Importo", value: (m) => m.amount },
      // Senza questa colonna l'export non permette di distinguere il
      // cassetto dal conto corrente: due registri diversi appiattiti in
      // uno solo, che è esattamente il difetto corretto il 13/08.
      { label: "Mezzo", value: (m) => (m.mezzo === "banca" ? "Banca" : "Contante") },
      { label: "Causale", value: (m) => m.causale?.label },
      { label: "Tipo documento", value: (m) => labelFor(CASH_DOCUMENT_TYPES, m.tipo_documento) },
      { label: "Rif. documento", value: (m) => m.document_reference },
      { label: "Finalità aziendale", value: (m) => m.business_purpose },
      { label: "CF raccoglitore", value: (m) => m.forager_tax_code },
      { label: "Regione di raccolta", value: (m) => m.harvest_region },
      { label: "Versamento titolare", value: (m) => (m.is_owner_injection ? "Sì" : "") },
      // ⚠️ Vuoto quando non è marcata, mai «No»: una colonna che scrive «No»
      //    su quasi tutte le righe si smette di leggere, e chi cerca gli
      //    investimenti in un foglio filtra su ciò che c'è.
      { label: "Investimento", value: (m) => (m.e_investimento ? "Sì" : "") },
      { label: "Nota", value: (m) => m.note },
    ]);
  };

  // Entrate, uscite e saldo da un posto solo (27/09/2026): il saldo è la
  // differenza dei due totali, non un secondo conto.
  const periodTotals = useMemo(() => totaliDelPeriodo(movements), [movements]);

  return (
    <div className="testo-sala max-w-5xl mx-auto pb-16">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
        <Link to="/cassa" className="tocco-bottone inline-flex items-center testo-sala text-b58-charcoal-soft hover:text-b58-terracotta-testo">
          ← Cassa
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {/* 🔴 SULLA TASCA IL CONTO, NON IL SALDO (31/08/2026) — la
              decisione del 30/08 alla lettera. Quanto e' uscito e per
              cosa: un numero che si legge per quello che e', invece di un
              saldo negativo che si legge come un debito. */}
          {inTasca && (
            <span className="testo-sala text-b58-charcoal-soft">
              Speso dalla tasca:{" "}
              <span className="font-medium text-b58-charcoal">
                {formatEUR(totaleTasca(contoTasca))}
              </span>
              {/* 🔴 LA RIGA «senza causale» NON SI MOSTRA (SPEC-0005). Da
                  quando la causale sulla tasca è fissa non se ne salva più
                  nessuna, quindi la spaccatura leggerebbe «senza causale»
                  sotto un modulo che ha appena dichiarato «Indeducibile» —
                  due parti della stessa schermata che raccontano cose
                  diverse dello stesso fatto.
                  ⚠️ Il TOTALE resta intero, quelle uscite comprese: si
                  toglie l'assenza, non il dato. E un movimento vecchio con
                  una causale scelta a mano continua a comparire con la sua. */}
              {spaccaturaTasca(contoTasca).length > 0 && (
                <span>
                  {" — "}
                  {spaccaturaTasca(contoTasca)
                    .map((r) => r.causale + " " + formatEUR(r.totale))
                    .join(" · ")}
                </span>
              )}
            </span>
          )}
          {/* 🔴 «CONTANTE IN CASSA» TOLTO (25/10/2026, decisione di Alessio).
              Contava i soli movimenti di prima nota, senza gli incassi in
              contanti dei conti chiusi e senza le mance: sul progetto di prova
              diceva −25.721,66 mentre il cassetto ne aveva 1.352,49. Il
              contante si legge in Cassa (`saldo_tesoreria`), che li somma. */}
          {!inTasca && balance && (
            <span className="testo-sala text-b58-charcoal-soft">
              Banca:{" "}
              <span className={`font-medium ${Number(balance.saldo_banca) < 0 ? "text-b58-terracotta-dark-testo" : "text-b58-charcoal"}`}>
                {formatEUR(balance.saldo_banca)}
              </span>
            </span>
          )}
          {entities && (
            <select
              aria-label="Di chi è il movimento"
              value={entityId}
              // ⚠️ Passando alla tasca con «entrata» gia' scelto, il salvataggio
              //    verrebbe respinto dal database per una scelta fatta PRIMA di
              //    cambiare soggetto — un rifiuto che non c'entra col gesto.
              //    Il verso torna su «uscita», che li' e' l'unico.
              onChange={(e) => {
                const scelto = e.target.value;
                setEntityId(scelto);
                // ⚠️ E il mezzo torna al contante per la stessa ragione: chi
                //    aveva scelto «Banca» su un altro soggetto si vedrebbe
                //    respinto per una scelta fatta PRIMA di cambiare
                //    soggetto, e con un messaggio che parla di conti
                //    correnti invece che della tasca.
                if (entities?.tasca && scelto === entities.tasca.id) {
                  setDirection("uscita");
                  // ⚠️ E il tipo documento torna a «non documentato» se era
                  //    una fattura: un valore fuori elenco in un menu a
                  //    tendina mostra la PRIMA opzione senza nessun errore
                  //    (trappola del 27/08), e qui la prima sarebbe
                  //    «Scontrino» — cioè un documento che nessuno ha detto
                  //    di avere.
                  setForm((f) => ({
                    ...f,
                    mezzo: "cassa",
                    tipo_documento:
                      f.tipo_documento === "fattura" || f.tipo_documento === "autofattura"
                        ? "non_documentato"
                        : f.tipo_documento,
                  }));
                }
              }}
              className="tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-1.5 testo-sala text-b58-charcoal"
            >
              <option value={entities.srls.id}>{entities.srls.name}</option>
              {entities.agricola && <option value={entities.agricola.id}>{entities.agricola.name}</option>}
              {entities.tasca && <option value={entities.tasca.id}>{entities.tasca.name}</option>}
            </select>
          )}
        </div>
      </div>

      <h1 className="font-display text-2xl text-b58-charcoal mb-6">Prima nota di cassa</h1>

      {error && (
        <p className="testo-sala text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 mb-4">{error}</p>
      )}

      {/* Nuovo movimento */}
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
        <h2 className="font-display testo-sala-grande text-b58-charcoal mb-4">Nuovo movimento</h2>
        <StriscaDallaVoce venuto={venuto} />
        <div className="bg-b58-campo rounded-lg border border-b58-charcoal/10 p-4">
          {/* ⚠️ Sulla tasca il verso e' uno solo, e la schermata lo DICE invece
              di sembrare rotta: un pulsante che sparisce senza spiegazione si
              legge come un guasto (lezione del 27/08 sulla caparra scalata). */}
          {inTasca && (
            <p className="testo-sala text-b58-charcoal-soft mb-3">
              Dalla tasca escono soldi e basta
              <Didascalia>
                È il contante che spendi di tuo, senza documento. Non è deducibile e non entra in
                nessun calcolo fiscale — serve solo a saperne il conto.
              </Didascalia>
            </p>
          )}
          {/* ⚠️ Il selezionato ha lo stesso aspetto su tutti e quattro i
              pulsanti (25/10/2026, Alessio): «Uscita» in rosso sembrava un
              errore. Il verso si legge dal segno nell'elenco. */}
          <div className={`flex gap-2 mb-3 ${inTasca ? "hidden" : ""}`}>
            <button
              type="button"
              onClick={() => setDirection("uscita")}
              className={`tocco-bottone flex-1 rounded-lg border px-3  testo-sala transition-colors ${
                form.direction === "uscita"
                  ? "border-b58-charcoal bg-b58-charcoal/5 text-b58-charcoal"
                  : "border-b58-charcoal/15 text-b58-charcoal-soft"
              }`}
            >
              Uscita
            </button>
            <button
              type="button"
              onClick={() => setDirection("entrata")}
              className={`tocco-bottone flex-1 rounded-lg border px-3  testo-sala transition-colors ${
                form.direction === "entrata"
                  ? "border-b58-charcoal bg-b58-charcoal/5 text-b58-charcoal"
                  : "border-b58-charcoal/15 text-b58-charcoal-soft"
              }`}
            >
              Entrata
            </button>
          </div>

          {/* Da dove passa il denaro. Fino al 13/08/2026 il modulo
              trattava TUTTO come contante: registrare un bonifico faceva
              calare il cassetto di soldi che non ne erano usciti.

              🔴 SULLA TASCA NON SI SCEGLIE (31/08/2026): la tasca E' il
              contante che Alessio tiene addosso — lo dice la decisione del
              30/08 e lo dice la frase qui sopra. Offrire «Banca» era
              offrire la possibilita' di sbagliare, e il rifiuto che ne
              usciva MANDAVA FUORI STRADA: misurato il 31/08, il database
              risponde «non c'e' nessun conto corrente registrato: aprilo
              da Cassa → Conti correnti» — cioe' manda ad aprire un conto
              in banca per una spesa fatta in contanti di tasca propria.
              ⚠️ Stessa forma di Uscita/Entrata qui sopra: non si spegne un
              pulsante, si toglie una scelta che non esiste. */}
          <div className={`flex gap-2 mb-3 ${inTasca ? "hidden" : ""}`}>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, mezzo: "cassa" }))}
              className={`tocco-bottone flex-1 rounded-lg border px-3  testo-sala transition-colors ${
                form.mezzo === "cassa"
                  ? "border-b58-charcoal bg-b58-charcoal/5 text-b58-charcoal"
                  : "border-b58-charcoal/15 text-b58-charcoal-soft"
              }`}
            >
              Contante
            </button>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, mezzo: "banca", is_owner_injection: false }))}
              className={`tocco-bottone flex-1 rounded-lg border px-3  testo-sala transition-colors ${
                form.mezzo === "banca"
                  ? "border-b58-charcoal bg-b58-charcoal/5 text-b58-charcoal"
                  : "border-b58-charcoal/15 text-b58-charcoal-soft"
              }`}
            >
              Banca
            </button>
          </div>

          {/* 🔴 SPEC-0010, 11/09/2026 — misurato col telefono: la giornata
              stava in mezza riga (132 punti) e la data ne chiedeva 181 (217 a
              64 punti per cm). Regola comune in index.css. */}
          <div className="riga-campi mb-3">
            <div className="cella-media">
              <label htmlFor="pn-importo" className={labelClass}>Importo €</label>
              <input
                id="pn-importo"
                type="number"
                step="0.01"
                min="0"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                className={inputClass}
              />
            </div>
            <CampoGiornata
              label="Giornata"
              value={form.movement_date}
              onChange={(v) => setForm((f) => ({ ...f, movement_date: v }))}
              oraFineSerata={oraFineSerata}
              frase="Questo movimento va sulla serata di"
              labelClass={labelClass}
              inputClass={inputClass}
              className="w-min"
            />
            <div className="cella-larga">
              <label htmlFor="pn-causale" className={labelClass}>Causale</label>
              {/* 🔴 SULLA TASCA LA CAUSALE NON SI SCEGLIE (SPEC-0005,
                  06/09/2026). Qui c'era il menu delle causali di uscita, e
                  offriva una scelta che il database non poteva rispettare:
                  dalla tasca l'unica classificazione ammessa è
                  «Indeducibile», e il trigger `guardia_movimenti_tasca`
                  (migrazione `20260830000012`) la impone comunque.
                  ⚠️ Un menu che si apre per essere smentito è la stessa
                  famiglia del pulsante premibile per essere respinto.
                  ⚠️ IL DIVIETO RESTA NEL DATABASE: questa riga non lo
                  sostituisce, evita solo di offrire il gesto sbagliato. */}
              {causaleFissa(inTasca) ? (
                <p
                  data-prova="causale-fissa"
                  className={`${inputClass} bg-b58-cream-dark/50 text-b58-charcoal-soft`}
                >
                  {causaleFissa(inTasca)}
                </p>
              ) : (
                <select
                  id="pn-causale"
                  value={form.causale_id}
                  onChange={(e) => setForm((f) => ({ ...f, causale_id: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">—</option>
                  {causaliForDirection.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="cella-larga">
              <label htmlFor="pn-tipo-documento" className={labelClass}>Tipo documento</label>
              <select
                id="pn-tipo-documento"
                value={form.tipo_documento}
                onChange={(e) => setForm((f) => ({ ...f, tipo_documento: e.target.value }))}
                className={inputClass}
              >
                {/* 🔴 SULLA TASCA NIENTE FATTURA (31/08/2026, deciso da
                    Alessio): la tasca è **per definizione spesa senza
                    fattura**, e un'opzione che non può mai essere giusta è
                    un errore che aspetta.
                    ⚠️ SOLO LÌ, non altrove: su Borgo 58 e sull'orto una
                    fattura è la normalità. Lo scontrino invece resta anche
                    sulla tasca — quello ce l'hai quasi sempre. */}
                {tipiDocumento.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
          </div>

          {showSimplifiedInvoiceHint && (
            <p className="testo-sala text-b58-gold-dark-testo bg-b58-gold/10 rounded-lg px-3 py-2 mb-3">
              Scontrino sotto i {SIMPLIFIED_INVOICE_THRESHOLD}€: hai chiesto la fattura semplificata
              (dando P.IVA/codice fiscale) per poter recuperare l'IVA? Con il solo scontrino l'IVA non è detraibile.
            </p>
          )}

          {isForager && (
            <div className="mb-3">
              <p className="testo-sala text-b58-charcoal-soft mb-2">
                Raccoglitore occasionale
                <Didascalia>
                  Regime L. 145/2018 per raccoglitori occasionali (funghi/prodotti selvatici non
                  legnosi): conserva codice fiscale del raccoglitore e riferimento F24 codice tributo
                  1853 come prova del forfait pagato. Dal 2026 è obbligatoria anche la regione di
                  raccolta.
                </Didascalia>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  aria-label="Codice fiscale del raccoglitore"
                  value={form.forager_tax_code}
                  onChange={(e) => setForm((f) => ({ ...f, forager_tax_code: e.target.value }))}
                  placeholder="Codice fiscale del raccoglitore"
                  className={inputClass}
                />
                <input
                  aria-label="Regione di raccolta"
                  value={form.harvest_region}
                  onChange={(e) => setForm((f) => ({ ...f, harvest_region: e.target.value }))}
                  placeholder="Regione di raccolta"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              {/* ⚠️ L'etichetta qui accanto compare con quella della
                  descrizione e serve solo a tenere allineate le due
                  caselle: senza, quella con il titolo diventa più alta e
                  l'altra si stira per raggiungerla. */}
              {descrizione.conEtichetta && (
                <label className={labelClass}>Rif. documento</label>
              )}
              <input
                aria-label="Rif. documento"
                value={form.document_reference}
                onChange={(e) => setForm((f) => ({ ...f, document_reference: e.target.value }))}
                placeholder={isForager ? "Rif. F24 codice tributo 1853" : "Rif. documento (facoltativo)"}
                className={inputClass}
              />
            </div>
            <div>
              {/* 🔴 «FINALITÀ AZIENDALE» È IL LINGUAGGIO DELLA VERIFICA
                  FISCALE, e sulla tasca non c'è nessuna verifica fiscale da
                  superare: lì quel riquadro serve a dire CHE COSA HAI
                  PAGATO. Il nome e l'esempio li decide
                  `campoDescrizione()`, non questa schermata.
                  ⚠️ Il titolo compare solo sulla tasca: altrove il campo
                  continua a chiamarsi come si chiamava, dentro il grigio. */}
              {descrizione.conEtichetta && (
                <label className={labelClass}>{descrizione.etichetta}</label>
              )}
              <input
                aria-label={descrizione.etichetta}
                value={form.business_purpose}
                onChange={(e) => setForm((f) => ({ ...f, business_purpose: e.target.value }))}
                placeholder={descrizione.segnaposto}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* 🔴 QUESTA FILA VA A CAPO — 26/09/2026, dal censimento a 360
                punti: casella dell'investimento e nota stavano su una riga
                che non poteva andare a capo, e la nota si stringeva fino a
                4,3 mm — un campo in cui non si riesce a scrivere. Sul
                telefono la nota scende e prende la riga intera; da `sm` in
                su resta larga 12 rem, come prima. */}
            <div data-riga-nota className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 sm:w-auto">
              {form.direction === "entrata" && form.mezzo === "cassa" && (
                <label className="tocco-campo flex items-center gap-2 testo-sala text-b58-charcoal-soft">
                  <input
                    type="checkbox"
                    checked={form.is_owner_injection}
                    onChange={(e) => setForm((f) => ({ ...f, is_owner_injection: e.target.checked }))}
                  />
                  Versamento titolare / fondo cassa
                </label>
              )}
              {/* 🔴 «INVESTIMENTO PER IL PROGETTO» — C11, 21/09/2026.
                  ⚠️ Sulle ENTRATE non compare, e non e' una questione di
                  ordine: e' il verso sbagliato. Il divieto vero sta nel
                  database, questa riga evita di offrire il gesto.
                  ⚠️ La spiegazione sta DIETRO IL SEGNO e non accanto al
                  nome: una nota affiancata a una spunta toglie spazio
                  proprio al nome che spiega — misurato il 25/08 su questa
                  stessa forma (174 punti alla nota, 107 al nome, su un
                  telefono da 390). */}
              {offreInvestimento && (
                <label
                  data-prova="investimento-creazione"
                  className="tocco-campo flex items-center gap-2 testo-sala text-b58-charcoal-soft"
                >
                  <input
                    type="checkbox"
                    checked={form.e_investimento}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, e_investimento: e.target.checked }));
                      if (!e.target.checked) setVoceNuova({ voceId: "", rataId: "" });
                    }}
                  />
                  <span>Investimento per il progetto</span>
                  <Didascalia etichetta="Cosa vuol dire «investimento per il progetto»">
                    Spunta questa casella quando la spesa serve a <strong>mettere in piedi il
                    locale</strong> — arredi, attrezzature, lavori, pratiche — e non alla gestione
                    di tutti i giorni. Serve solo a rispondere a «quanto è costato aprire»:
                    non cambia la deducibilità, l'IVA né nessun calcolo delle imposte.
                    <br />
                    Si mette e si toglie quando vuoi, anche dopo, da questa stessa pagina.
                    Serve anche dopo l'apertura, per le rate del piano dell'investimento.
                  </Didascalia>
                </label>
              )}
              {offreInvestimento && form.e_investimento && (
                <div data-prova="investimento-voce-creazione" className="w-full">
                  <ScegliVoce valore={voceNuova} onCambia={setVoceNuova} disabilitata={saving} />
                </div>
              )}
              <input
                aria-label="Nota"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Nota (facoltativa)"
                data-campo-nota
                className={`${inputClass} min-w-0 sm:w-48`}
              />
            </div>
            <button
              type="button"
              disabled={saving || !form.amount || Number(form.amount) <= 0}
              onClick={handleAdd}
              className="tocco-bottone rounded-lg bg-b58-azione text-b58-sul-colore testo-sala px-4  disabled:opacity-60"
            >
              {saving ? "Registro…" : "+ Registra movimento"}
            </button>
          </div>
        </div>
      </div>

      {/* Elenco + filtri */}
      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6">
        <div className="flex items-end justify-between gap-3 flex-wrap mb-4">
          {/* SPEC-0010, 11/09/2026: la stessa regola della barra di Fatture
              Fornitori — date con la loro larghezza, «Azzera» sul telefono su
              una riga sua. */}
          <div className="riga-campi">
            <div>
              <label htmlFor="pn-dal" className={labelClass}>Dal</label>
              <input id="pn-dal" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputClass} campo-data`} />
            </div>
            <div>
              <label htmlFor="pn-al" className={labelClass}>Al</label>
              <input id="pn-al" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputClass} campo-data`} />
            </div>
            {(from || to) && (
              <div className="riga-campi-gesti">
                <button
                  type="button"
                  onClick={() => { setFrom(""); setTo(""); }}
                  className="tocco-bottone rounded-lg border border-b58-charcoal/15 px-3  testo-sala text-b58-charcoal-soft hover:bg-b58-cream-dark"
                >
                  Azzera
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={movements.length === 0}
            className="tocco-bottone rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark transition-colors text-b58-charcoal testo-sala font-medium px-4  disabled:opacity-40"
          >
            Esporta CSV
          </button>
        </div>

        {loading ? (
          <p className="testo-sala text-b58-charcoal-soft">Caricamento…</p>
        ) : movements.length === 0 ? (
          <p className="testo-sala text-b58-charcoal-soft/60">Nessun movimento nel periodo.</p>
        ) : (
          <>
            {/* 🔴 TRE NUMERI CON IL LORO NOME — 27/09/2026. Prima era «Totali
                periodo: +1.750,00 € −3.030,85 €»: due cifre senza etichetta,
                e nessuna differenza. Stessi colori e segni di prima; il
                saldo prende il colore del suo segno. */}
            <dl data-totali-periodo className="flex flex-wrap gap-x-6 gap-y-1 testo-sala mb-3">
              <div data-totale="entrate">
                <dt className="inline text-b58-charcoal-soft">Entrate </dt>
                <dd className="inline text-b58-olive-dark-testo font-medium">+{formatEUR(periodTotals.inc)}</dd>
              </div>
              <div data-totale="uscite">
                <dt className="inline text-b58-charcoal-soft">Uscite </dt>
                <dd className="inline text-b58-terracotta-dark-testo font-medium">−{formatEUR(periodTotals.out)}</dd>
              </div>
              <div data-totale="saldo">
                <dt className="inline text-b58-charcoal-soft">Saldo del periodo </dt>
                <dd
                  className={`inline font-medium ${
                    periodTotals.saldo < 0 ? "text-b58-terracotta-dark-testo" : "text-b58-olive-dark-testo"
                  }`}
                >
                  {periodTotals.saldo < 0 ? "−" : "+"}
                  {formatEUR(Math.abs(periodTotals.saldo))}
                </dd>
              </div>
            </dl>
            {/* 🔴 LA TABELLA DIVENTA IL TELAIO (31/08/2026), e il difetto
                l'ha trovato una MISURA, non una rilettura: aperta a 390
                punti con venti righe dentro, questa tabella sbordava di
                **43 punti** — e lo sbordo era DENTRO il riquadro
                (`overflow-x-auto`), cioe' nel punto esatto in cui la
                decisione del 21/08 «mai scorrimento laterale» sembrava
                rispettata e non lo era.
                ⚠️ E LO ZERO DELLA TASCA NON PROVAVA NIENTE: sulla tasca,
                che e' vuota, la stessa misura diceva zero sbordi. E' la
                regola del 30/08 — *uno zero misurato su dati magri si
                legge come una cura*. Il difetto e' comparso solo tornando
                su Borgo 58, dove le righe ci sono.
                ⚠️ La forma non e' nuova: e' `ElencoAdattivo`, il telaio
                del 29/08 — blocchetti sul telefono, tabella sul computer,
                coi campi dichiarati UNA VOLTA SOLA. */}
            {/* `tabellaDa="xl"` (27/09/2026, audit visivo): a 768 la tabella
                chiedeva 799 punti in 656 e l'importo finiva fuori dalla
                vista. Le schede restano fino a 1280. */}
            <ElencoAdattivo
              tabellaDa="xl"
              schedeSeparate
              righe={movements}
              chiave={(m) => m.id}
              titolo={(m) => formatDate(m.movement_date)}
              intestazioneTitolo="Data"
              campi={(m) => [
                {
                  chiave: "mezzo",
                  etichetta: "Da dove",
                  // ⚠️ Cassa e banca sono due saldi che non si sommano mai:
                  //    leggerli confusi e' leggerli sbagliati. Fino al
                  //    collaudo del 17/08 questa colonna non c'era, e due
                  //    uscite comparivano identiche.
                  valore: m.mezzo === "banca" ? "Banca" : "Contante",
                },
                {
                  chiave: "causale",
                  etichetta: "Causale",
                  // ⚠️ La nota va insieme alla causale e non in una colonna
                  //    sua: le causali di sistema si chiamano «Uscita» e
                  //    «Altra uscita», quindi due righe diverse comparirebbero
                  //    con la stessa parola sopra. La descrizione la scrive
                  //    lui nella nota.
                  valore: [
                    m.causale?.label ?? "—",
                    m.is_owner_injection ? "(versamento titolare)" : "",
                    m.business_purpose || "",
                    m.note || "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                },
                {
                  chiave: "documento",
                  etichetta: "Documento",
                  valore: [
                    labelFor(CASH_DOCUMENT_TYPES, m.tipo_documento),
                    m.document_reference || "",
                    m.harvest_region ? `Regione: ${m.harvest_region}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                },
                {
                  chiave: "importo",
                  etichetta: "Importo",
                  forte: true,
                  valore: `${m.direction === "entrata" ? "+" : "−"}${formatEUR(m.amount)}`,
                },
              ]}
              // 🔴 UNA RIGA MARCATA SI RICONOSCE, senza rendere rumorosa la
              //    schermata: un segno corto accanto alla data, non una
              //    colonna in piu' che direbbe «no» su quasi tutte le righe.
              //    E' la stessa regola con cui l'Agenda ha tolto la colonna
              //    della provenienza (10/09).
              segno={(m) =>
                m.e_investimento ? (
                  <span
                    data-prova="segno-investimento"
                    title="Investimento per il progetto"
                    className="rounded-full bg-b58-gold/20 text-b58-gold-dark-testo px-2 testo-sala"
                  >
                    investimento
                  </span>
                ) : null
              }
              aperta={(m) => (
                // 🔴 UNA FASCIA SOLA — 27/09/2026, secondo batch visivo.
                //    Prima casella e «Rimuovi» stavano su due righe, più la
                //    spiegazione ripetuta sotto ogni entrata: ogni movimento
                //    diventava alto il doppio. Ora stanno affiancati, con i
                //    5 mm dei gesti pericolosi fra loro (`gesti-pericolosi`,
                //    che va a capo invece di sbordare), «Rimuovi» a destra.
                <div data-fascia-movimento className="gesti-pericolosi justify-between">
                  {/* 🔴 IL GESTO SULLA RIGA GIA' SCRITTA (C11). Compare solo
                      dove il database lo ammette; dove non lo ammette, al
                      suo posto c'e' la RAGIONE — l'assenza muta di un gesto
                      si legge come un guasto. Dal 27/09 la ragione intera
                      sta dietro il «?», e a vista resta una frase corta. */}
                  {idoneoAInvestimento(m) ? (
                    <div data-prova="investimento-riga" className="flex flex-1 min-w-0">
                    <SpuntaConVoce
                      etichetta="Investimento per il progetto"
                      segnata={Boolean(m.e_investimento)}
                      occupata={marcando === m.id}
                      onSegna={(voce) => handleInvestimento(m, true, voce)}
                      onTogli={() => handleInvestimento(m, false)}
                    >
                      {/* Sul telefono la parola sola: per intero, accanto a
                          «Rimuovi» a 360 punti non ci stava e lo spingeva
                          sotto. Il nome della casella resta intero. */}
                      <span>
                        <span className="sm:hidden">Investimento</span>
                        <span className="hidden sm:inline">Investimento per il progetto</span>
                      </span>
                    </SpuntaConVoce>
                    </div>
                  ) : (
                    // `flex-1` SENZA `min-w-0`: la frase va a capo nel suo spazio
                    // invece di spingere «Rimuovi» sotto, e quando «Rimuovi»
                    // si apre nella sua conferma è lei a scendere di riga.
                    <p data-prova="investimento-no" className="flex-1 testo-sala text-b58-charcoal-soft/70">
                      Non è un investimento
                      <Didascalia etichetta="Perché questo movimento non è un investimento">
                        {ragioneNonIdoneo(m)}
                      </Didascalia>
                    </p>
                  )}
                  {daCollocare.has(m.id) ? (
                    <p data-prova="movimento-da-collocare" className="testo-sala text-b58-charcoal-soft">
                      Viene da «Da collocare»: per toglierlo vai a{" "}
                      <Link to="/cassa/da-collocare" className="tocco-inline underline">
                        «Da collocare» → «Annulla la collocazione»
                      </Link>
                      .
                    </p>
                  ) : (
                    <ConfermaDistruttiva
                      etichetta="Rimuovi"
                      cosaSparisce={`il movimento del ${formatDate(m.movement_date)} da ${formatEUR(m.amount)}`}
                      onConferma={() => handleDelete(m.id)}
                    />
                  )}
                  {erroreRiga?.id === m.id && (
                    <p
                      role="alert"
                      data-prova="errore-riga"
                      className="basis-full testo-sala-grande text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2"
                    >
                      {erroreRiga.testo}{" "}
                      {erroreRiga.daCollocare && (
                        <Link to="/cassa/da-collocare" className="tocco-inline underline">Vai a «Da collocare»</Link>
                      )}
                    </p>
                  )}
                </div>
              )}
            />
          </>
        )}
      </div>
    </div>
  );
}
