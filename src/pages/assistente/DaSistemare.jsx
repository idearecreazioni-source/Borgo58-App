import { useCallback, useEffect, useRef, useState } from "react";
import { annotaDaSistemare, listDaSistemare, urlFotoDaSistemare } from "../../lib/api/daSistemare";
import { preparaFoto } from "../../lib/api/assistenteFoto";
import { formatDate } from "../../lib/constants";

// «Da sistemare»: il promemoria al volo. Foto e/o due righe, «Salva», e
// basta: non si registra niente e MEMO non viene chiamato.
export default function DaSistemare() {
  const campoFoto = useRef(null);
  // La chiave nasce una volta per promemoria e cambia solo dopo un
  // salvataggio riuscito: «Riprova» non crea doppioni.
  const chiave = useRef(crypto.randomUUID());
  const [testo, setTesto] = useState("");
  const [foto, setFoto] = useState(null);
  const [preparando, setPreparando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState("");
  const [salvato, setSalvato] = useState(false);
  const [voci, setVoci] = useState(null);
  const [erroreElenco, setErroreElenco] = useState("");

  const ricarica = useCallback(() => {
    setErroreElenco("");
    listDaSistemare()
      .then(setVoci)
      .catch((e) => setErroreElenco(e.message));
  }, []);
  useEffect(ricarica, [ricarica]);

  const scegli = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrore("");
    setSalvato(false);
    setPreparando(true);
    try {
      setFoto(await preparaFoto(file));
    } catch (err) {
      setErrore(err.message);
    } finally {
      setPreparando(false);
    }
  };

  const salva = async (e) => {
    e.preventDefault();
    setErrore("");
    setSalvato(false);
    setSalvando(true);
    try {
      await annotaDaSistemare({ chiave: chiave.current, testo, pronta: foto });
      chiave.current = crypto.randomUUID();
      setTesto("");
      setFoto(null);
      setSalvato(true);
      ricarica();
    } catch (err) {
      setErrore(err.message);
    } finally {
      setSalvando(false);
    }
  };

  const apriFoto = async (path) => {
    // La finestra si apre subito, nel gesto: dopo l'attesa il telefono la blocca.
    const finestra = window.open("", "_blank");
    try {
      const url = await urlFotoDaSistemare(path);
      if (finestra) finestra.location = url;
      else window.location = url;
    } catch (err) {
      finestra?.close();
      setErroreElenco(err.message);
    }
  };

  const vuoto = !testo.trim() && !foto;

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="font-display text-2xl md:text-3xl text-b58-charcoal mb-1">Da sistemare</h1>
      <p className="testo-sala text-b58-charcoal-soft mb-4">
        Un promemoria al volo: una foto, due righe, o tutt&apos;e due. Qui non si registra niente.
      </p>

      <form onSubmit={salva} className="space-y-3">
        <input
          ref={campoFoto}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={scegli}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => campoFoto.current?.click()}
          disabled={preparando || salvando}
          className="tocco-azione testo-sala-lontano w-full rounded-xl border border-stone-300 px-4 py-2 font-medium text-b58-charcoal disabled:opacity-50"
        >
          {preparando ? "Preparo la foto…" : foto ? "📷 Rifai la foto" : "📷 Fotografa"}
        </button>
        {foto && (
          <div>
            <img
              src={foto.anteprima}
              alt="La foto appena scattata"
              className="max-h-64 w-auto rounded-md border border-stone-300"
            />
            <button
              type="button"
              onClick={() => setFoto(null)}
              disabled={salvando}
              className="tocco-inline testo-sala underline text-b58-charcoal-soft"
            >
              Togli la foto
            </button>
          </div>
        )}

        <label className="block">
          <span className="testo-sala text-b58-charcoal">Due righe (puoi dettarle col microfono della tastiera)</span>
          <textarea
            value={testo}
            onChange={(e) => {
              setTesto(e.target.value);
              setSalvato(false);
            }}
            rows={4}
            maxLength={2000}
            className="testo-sala mt-1 w-full rounded-md border border-stone-300 p-2"
          />
        </label>

        <button
          type="submit"
          disabled={vuoto || salvando || preparando}
          className="tocco-azione-grande testo-sala-lontano w-full rounded-xl bg-b58-inverso px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {salvando ? "Salvo…" : "Salva"}
        </button>
      </form>

      {errore && (
        <p role="alert" className="testo-sala mt-3 text-b58-terracotta-dark-testo">
          Non ho salvato: {errore}
        </p>
      )}
      {salvato && (
        <p role="status" className="testo-sala mt-3 rounded-md bg-b58-azione/10 p-2 text-b58-azione-dark-testo">
          Salvato. Non ho registrato niente.
        </p>
      )}

      <h2 className="font-display text-xl text-b58-charcoal mt-8 mb-2">
        Aperte{voci ? ` (${voci.length})` : ""}
      </h2>
      {erroreElenco && (
        <p className="testo-sala text-b58-terracotta-dark-testo">
          Non sono riuscito a leggere l&apos;elenco: {erroreElenco}{" "}
          <button type="button" onClick={ricarica} className="tocco-inline underline">
            Riprova
          </button>
        </p>
      )}
      {voci && voci.length === 0 && <p className="testo-sala text-b58-charcoal-soft">Niente in sospeso.</p>}
      {voci && voci.length > 0 && (
        <ul className="space-y-2">
          {voci.map((v) => (
            <li key={v.id} className="rounded-lg border border-stone-300 p-3">
              <p className="testo-sala text-b58-charcoal-soft">{formatDate(v.creata_il.slice(0, 10))}</p>
              {v.testo && <p className="testo-sala whitespace-pre-wrap break-words text-b58-charcoal">{v.testo}</p>}
              {v.foto_path && (
                <button type="button" onClick={() => apriFoto(v.foto_path)} className="tocco-inline testo-sala underline">
                  Guarda la foto
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
