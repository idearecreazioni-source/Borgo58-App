import { useRef, useState } from "react";
import { preparaFoto } from "../../lib/api/assistenteFoto";

/** Il bottone della foto dentro la stanza: salva, fa leggere, avvisa. */
export default function FotografaScontrino({ onFotografa, onFatto }) {
  const scelta = useRef(null);
  // La foto non ancora salvata e la sua chiave: «Riprova» ripassa le stesse.
  const daSalvare = useRef(null);
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const [avviso, setAvviso] = useState("");

  const salva = async () => {
    setLavoro(true);
    setErrore("");
    setAvviso("");
    try {
      const { pronta, chiave } = daSalvare.current;
      const esito = await onFotografa(pronta, chiave);
      daSalvare.current = null;
      setAvviso(esito?.avviso ?? "");
      await onFatto();
    } catch (e) {
      setErrore(e.message);
    } finally {
      setLavoro(false);
    }
  };

  const scegli = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrore("");
    try {
      daSalvare.current = { pronta: await preparaFoto(file), chiave: crypto.randomUUID() };
    } catch (err) {
      setErrore(err.message);
      return;
    }
    await salva();
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => scelta.current?.click()}
        disabled={lavoro}
        className="tocco-bottone w-full rounded-lg px-4 testo-sala font-medium text-b58-charcoal ring-1 ring-b58-charcoal/15 disabled:opacity-50"
      >
        {lavoro ? "Sto leggendo la foto…" : "Fotografa uno scontrino"}
      </button>
      <input ref={scelta} type="file" accept="image/*" capture="environment" className="hidden" onChange={scegli} />
      {avviso && (
        <p role="status" className="testo-sala text-b58-ambra-dark-testo">
          {avviso}
        </p>
      )}
      {errore && (
        <div role="alert" className="testo-sala text-b58-terracotta-dark-testo">
          <p>{errore}</p>
          {daSalvare.current && (
            <button type="button" onClick={salva} disabled={lavoro} className="tocco-bottone underline">
              Riprova
            </button>
          )}
        </div>
      )}
    </div>
  );
}
