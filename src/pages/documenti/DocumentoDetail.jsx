import { useEffect, useState } from "react";
import { senzaInglese } from "../../lib/calcoli/erroriDiRete";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { deleteDocument, getDocument, getDocumentUrl, sezioniArchivio, updateDocument } from "../../lib/api/documents";
import { leggiContenutoDocumento } from "../../lib/api/assistente";
import { confermaDataDocumento, impostaNoAi } from "../../lib/api/importDrive";
import { formatDate } from "../../lib/constants";
import { leggi, nonLetto } from "../../lib/calcoli/letture";
import DatoNonLetto from "../../components/DatoNonLetto";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";

export default function DocumentoDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [leggendo, setLeggendo] = useState(false);
  const [esitoLettura, setEsitoLettura] = useState(null);
  const [sezioni, setSezioni] = useState([]);
  const [cambiandoNoAi, setCambiandoNoAi] = useState(false);
  const [confermandoData, setConfermandoData] = useState(false);

  useEffect(() => {
    setLoading(true);
    getDocument(id)
      .then(setDoc)
      .catch((e) => {
        if (e.code === "PGRST116") setNotFound(true);
        else setError(e.message);
      })
      .finally(() => setLoading(false));
  }, [id]);

  // 🔴 LE SEZIONI SI CHIEDONO PASSANDO QUELLA CHE IL DOCUMENTO PORTA GIA'
  //    (30/08/2026), e non e' un di piu': un menu a tendina che riceve un
  //    valore fuori elenco **mostra la prima opzione**, senza nessun errore
  //    (trappola del 27/08, vista a schermo). Su un documento archiviato con
  //    una sezione poi spenta, aprire la scheda e salvare gliela
  //    cambierebbe — e il difetto sarebbe indistinguibile da una scelta.
  // ⚠️ Si aspetta il documento, perche' la sua sezione e' il parametro.
  // ⚠️ `haDoc` e non `doc` (notte del 28/10): `doc` cambia a ogni lettera
  //    scritta nella scheda, e ogni lettera rifaceva questa lettura.
  const haDoc = Boolean(doc);
  useEffect(() => {
    if (!doc) return;
    // ⚠️ `leggi` invece di un `catch` che svuota: se la lettura fallisce il
    //    valore resta il segno «non letto», e la schermata lo dichiara invece
    //    di mostrare un menu vuoto che si legge «non ce ne sono».
    leggi(sezioniArchivio(doc.doc_type ?? null)).then(setSezioni);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.doc_type, haDoc]);

  const inputClass =
    "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala-grande text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
  const labelClass = "block testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft mb-1.5";

  const setField = (field, value) => setDoc((d) => ({ ...d, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await updateDocument(id, {
        title: doc.title,
        doc_type: doc.doc_type,
        document_date: doc.document_date || null,
        counterparties: doc.counterparties,
        amount: doc.amount === "" ? null : doc.amount,
        expiry_date: doc.expiry_date || null,
        note: doc.note,
      });
      setDoc(saved);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // «La data è giusta»: si spegne solo il segno; le altre correzioni non ancora salvate restano dov'erano.
  const dataGiusta = async () => {
    setConfermandoData(true);
    setError("");
    try {
      const saved = await confermaDataDocumento(id);
      setDoc((d) => ({ ...d, data_incerta: saved.data_incerta }));
    } catch (e) {
      setError(senzaInglese(e, "confermare la data"));
    } finally {
      setConfermandoData(false);
    }
  };

  const cambiaNoAi = async (valore) => {
    setCambiandoNoAi(true);
    setError("");
    try {
      const saved = await impostaNoAi(id, valore);
      // Si aggiorna solo il segno: le altre correzioni non ancora salvate restano dov'erano.
      setDoc((d) => ({ ...d, no_ai: saved.no_ai }));
    } catch (e) {
      setError(`Non sono riuscito a cambiare il segno: ${e.message}`);
    } finally {
      setCambiandoNoAi(false);
    }
  };

  const openFile = async () => {
    try {
      const url = await getDocumentUrl(doc.storage_path);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setError(e.message);
    }
  };

  // Il contenuto del file dentro il documento: è ciò che permette a
  // «Chiedi all'archivio» di rispondere su questo documento invece di
  // dire «ne conosco solo la scheda».
  const leggiContenuto = async (rileggi = false) => {
    setLeggendo(true);
    setError("");
    setEsitoLettura(null);
    try {
      const r = await leggiContenutoDocumento(id, { rileggi });
      setEsitoLettura(r);
      setDoc(await getDocument(id));
    } catch (e) {
      setError(e.message);
    } finally {
      setLeggendo(false);
    }
  };

  // ⚠️ Niente `setDeleting`/`setConfirmDelete`: quello stato vive dentro
  // `<ConfermaDistruttiva>`, che gira il bottone in «Elimino…» e si
  // rimette a posto da sé anche quando l'azione fallisce. Qui resta solo
  // ciò che è di questa schermata: cancellare, e dove andare dopo.
  const handleDelete = async () => {
    setError("");
    try {
      await deleteDocument(doc);
      navigate("/documenti");
    } catch (e) {
      setError(e.message);
    }
  };

  if (notFound) return <Navigate to="/documenti" replace />;
  if (loading || !doc) {
    return <p className="testo-sala-grande text-b58-charcoal-soft max-w-2xl mx-auto">Caricamento…</p>;
  }

  return (
    <div className="max-w-2xl mx-auto pb-16">
      <Link to="/documenti" className="tocco-bottone inline-flex items-center testo-sala-grande text-b58-charcoal-soft hover:text-b58-terracotta-testo">
        ← Archivio documenti
      </Link>

      {error && (
        <p className="testo-sala-grande text-b58-terracotta-dark-testo bg-b58-terracotta/10 rounded-lg px-3 py-2 my-4">{error}</p>
      )}

      <div className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mt-3">
        <input
          value={doc.title}
          onChange={(e) => setField("title", e.target.value)}
          className="font-display text-xl tocco-campo text-b58-charcoal bg-transparent border-b border-transparent hover:border-b58-charcoal/20 focus:border-b58-terracotta focus:outline-none w-full mb-4"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label className={labelClass}>Sezione</label>
            {nonLetto(sezioni) ? (
              <DatoNonLetto
                cosa="le sezioni dell'archivio"
                nonVuolDire="che questo documento non abbia una sezione"
                onRiprova={() => leggi(sezioniArchivio(doc.doc_type ?? null)).then(setSezioni)}
              />
            ) : (
            <select value={doc.doc_type ?? ""} onChange={(e) => setField("doc_type", e.target.value)} className={inputClass}>
              <option value="">Senza sezione</option>
              {sezioni.map((s) => (
                <option key={s.codice} value={s.codice}>
                  {s.etichetta}{s.attiva ? "" : " (non si usa più)"}
                </option>
              ))}
            </select>
            )}
          </div>
          <div>
            <label className={labelClass}>Controparti</label>
            <input value={doc.counterparties ?? ""} onChange={(e) => setField("counterparties", e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Data documento</label>
            <input type="date" value={doc.document_date ?? ""} onChange={(e) => setField("document_date", e.target.value)} className={inputClass} />
            {doc.data_incerta === true && (
              <div className="mt-1.5 testo-sala text-b58-charcoal-soft" role="status">
                <span className="font-medium text-b58-terracotta">Data da verificare</span>: è quella dell'ultima modifica del file, non
                per forza quella del documento. Se la cambi e salvi, il segno sparisce. «La data è giusta» tiene la data com'è già salvata.{" "}
                <button
                  type="button"
                  onClick={dataGiusta}
                  disabled={confermandoData}
                  className="tocco-campo underline underline-offset-2 text-b58-terracotta disabled:opacity-50"
                >
                  {confermandoData ? "Un momento…" : "La data è giusta"}
                </button>
              </div>
            )}
          </div>
          <div>
            <label className={labelClass}>Scadenza</label>
            <input type="date" value={doc.expiry_date ?? ""} onChange={(e) => setField("expiry_date", e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Importo €</label>
            <input type="number" step="0.01" value={doc.amount ?? ""} onChange={(e) => setField("amount", e.target.value)} className={inputClass} />
          </div>
        </div>

        <div className="mb-4">
          <label className={labelClass}>Nota</label>
          <textarea value={doc.note ?? ""} onChange={(e) => setField("note", e.target.value)} rows={2} className={inputClass} />
        </div>

        {doc.storage_path ? (
          <div className="mb-4 testo-sala-grande">
            <span className="text-b58-charcoal-soft">File: </span>
            <button onClick={openFile} className="text-b58-terracotta-testo hover:text-b58-terracotta-dark-testo">
              {doc.file_name || "apri"}
            </button>
          </div>
        ) : (
          <p className="testo-sala text-b58-charcoal-soft/60 mb-4">Nessun file allegato (solo metadati).</p>
        )}

        {/* 🔴 «NON FAR LEGGERE ALL'AI» (22/11/2026, C2). Acceso, questo documento sparisce da «Chiedi all'archivio», dalla
            chat di MEMO e dalla lettura del file. Si cambia con un gesto solo e si salva subito: un interruttore che
            aspetta «Salva modifiche» si lascerebbe spento credendolo acceso. */}
        <div className="mb-4 rounded-lg bg-b58-campo border border-b58-charcoal/10 p-3">
          <label className="flex items-start gap-3 testo-sala-grande text-b58-charcoal cursor-pointer">
            <input
              type="checkbox"
              checked={doc.no_ai === true}
              disabled={cambiandoNoAi}
              onChange={(e) => cambiaNoAi(e.target.checked)}
              className="mt-1"
            />
            <span>
              Non far leggere questo documento all&apos;AI
              <span className="block testo-sala text-b58-charcoal-soft">
                {doc.no_ai === true
                  ? "Acceso: MEMO e «Chiedi all'archivio» non lo leggono e non lo nominano."
                  : "Spento: MEMO e «Chiedi all'archivio» possono leggerlo."}
              </span>
            </span>
          </label>
          {doc.sensibile && (
            <p className="testo-sala text-b58-charcoal-soft mt-2">Segnato come riservato: {doc.sensibile}.</p>
          )}
        </div>

        {/* Il contenuto letto dentro il file. Senza, l'assistente conosce
            di questo documento solo i campi qui sopra. */}
        {doc.storage_path && !doc.no_ai && (
          <div className="mb-4 rounded-lg bg-b58-campo border border-b58-charcoal/10 p-3">
            {doc.testo ? (
              <p className="testo-sala text-b58-charcoal-soft">
                Contenuto letto: <strong>{doc.testo.length}</strong> caratteri. «Chiedi
                all'archivio» può rispondere su questo documento.
                <button
                  onClick={() => leggiContenuto(true)}
                  disabled={leggendo}
                  className="ml-2 underline hover:text-b58-charcoal disabled:opacity-40"
                >
                  {leggendo ? "rileggo…" : "rileggi"}
                </button>
              </p>
            ) : (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="testo-sala text-b58-charcoal-soft">
                  Contenuto non ancora letto: di questo documento MEMO conosce solo la
                  scheda qui sopra.
                </p>
                <button
                  onClick={() => leggiContenuto(false)}
                  disabled={leggendo}
                  className="tocco-campo rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark disabled:opacity-40 transition-colors text-b58-charcoal testo-sala font-medium px-3 py-1.5"
                >
                  {leggendo ? "Leggo…" : "Leggi il contenuto"}
                </button>
              </div>
            )}
            {leggendo && (
              <p className="testo-sala text-b58-charcoal-soft/70 mt-2">
                Un documento lungo può richiedere un minuto.
              </p>
            )}
            {esitoLettura && !leggendo && (
              <p className="testo-sala text-b58-charcoal-soft/70 mt-2">
                {esitoLettura.gia_letto
                  ? "Il contenuto c'era già."
                  : `${esitoLettura.caratteri} caratteri, ${esitoLettura.come}.`}
                {esitoLettura.troncato && " Il documento era lungo: la lettura si è fermata prima della fine."}
              </p>
            )}
          </div>
        )}

        {doc.task_id && doc.expiry_date && (
          <p className="testo-sala text-b58-charcoal-soft/70 mb-4">
            Impegno in Agenda attivo per la scadenza del {formatDate(doc.expiry_date)}.
          </p>
        )}

        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* 🔴 ERA UNA CONFERMA RIFATTA A MANO (22/08). Faceva le stesse
              tre cose di `<ConfermaDistruttiva>` — il bottone che si gira
              in riga di conferma, «Sì, elimina», «Annulla» — ma con un
              `gap-2`, cioè **1,08 mm veri** fra il gesto irreversibile e
              il suo contrario. Il componente è stato portato a **5 mm**
              stamattina, e questa copia non l'ha saputo.
              ⚠️ È il doppione nella sua forma classica: due posti che
              dicono *esattamente* la stessa cosa, quindi non si sorveglia
              — si toglie. E c'era da vederlo dentro il commento del
              componente stesso, che dichiara *«la forma è quella che
              "Elimina dipendente" usa dal 09/08»*: la forma era stata
              estratta di qui, e i due originali erano rimasti indietro. */}
          <ConfermaDistruttiva
            etichetta="Elimina documento"
            domanda="Eliminare documento e file?"
            onConferma={handleDelete}
          />
          <button onClick={handleSave} disabled={saving} className="tocco-campo rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-60 transition-colors text-b58-sul-colore testo-sala-grande font-medium px-4 py-2">
            {saving ? "Salvo…" : "Salva modifiche"}
          </button>
        </div>
      </div>
    </div>
  );
}
