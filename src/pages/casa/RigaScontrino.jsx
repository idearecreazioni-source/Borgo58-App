import { useRef, useState } from "react";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import { idCategoria } from "../../lib/api/contiDiCasa";
import { collocaSpesa, eliminaSpesa, togliFotoSpesa } from "../../lib/api/speseDaCollocare";
import { CATEGORIE_USCITA } from "../../lib/calcoli/contiDiCasa";
import { campiIniziali, campiPer, cosaMancaPer } from "../../lib/calcoli/daCollocare";
import { unaVoltaSola } from "../../lib/calcoli/voce";
import { dataLocale, formatDate, formatEUR } from "../../lib/constants";

// UNO SCONTRINO A CASA (28/12/2026). Due soli esiti: pagato in contanti, quindi
// entra nei conti; oppure non si registra (pagato con un conto che a Casa non
// si tiene). Le destinazioni del ristorante qui non servono.

const campo =
  "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
const etichetta = "block testo-sala font-medium text-b58-charcoal-soft mb-1";

export default function RigaScontrino({ spesa, foto, onCollocata, onTolta, tornata }) {
  // Senza data sullo scontrino vale il giorno della foto, non quello in cui si registra.
  const giorno = spesa.data ?? dataLocale(new Date(spesa.creata_il));
  const [campi, setCampi] = useState(() => ({ ...campiIniziali(spesa), data: giorno, mezzo: "cassa" }));
  const [categoria, setCategoria] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const guardia = useRef(unaVoltaSola());

  const imposta = (k) => (e) => setCampi((c) => ({ ...c, [k]: e.target.value }));

  const registra = async () => {
    const manca = cosaMancaPer("prima_nota", campi);
    if (!campi.data) manca.push("il giorno");
    if (!categoria) manca.push("la categoria");
    if (manca.length) return setErrore(`Manca ${manca.join(", ")}.`);
    if (!guardia.current.prendi("registra")) return;
    setErrore("");
    setLavoro(true);
    try {
      const causale_id = await idCategoria(categoria, "uscita");
      const esito = await collocaSpesa(spesa.id, "prima_nota", campiPer("prima_nota", { ...campi, causale_id }));
      let fotoRimasta = null;
      if (esito?.foto_da_togliere) {
        try {
          await togliFotoSpesa(spesa.id, esito.foto_da_togliere);
        } catch (e) {
          fotoRimasta = e.message;
        }
      }
      onCollocata(spesa.id, "prima_nota", fotoRimasta);
    } catch (e) {
      setErrore(e.message);
    } finally {
      guardia.current.lascia("registra");
      setLavoro(false);
    }
  };

  const nonRegistrare = async () => {
    setErrore("");
    try {
      onTolta(spesa.id, await eliminaSpesa(spesa.id));
    } catch (e) {
      setErrore(e.message);
    }
  };

  return (
    <li className="rounded-xl bg-b58-parchment p-4 ring-1 ring-b58-charcoal/10 space-y-3" data-spesa={spesa.id}>
      {tornata && <p className="testo-sala text-b58-olive-dark-testo">{tornata}</p>}
      <div className="flex gap-3">
        {foto}
        <div className="min-w-0 flex-1">
          <p className="testo-sala-grande font-semibold text-b58-charcoal">
            {spesa.importo != null ? formatEUR(spesa.importo) : "importo non letto"}
            {spesa.controparte && <span className="font-normal"> · {spesa.controparte}</span>}
          </p>
          {spesa.descrizione && <p className="testo-sala text-b58-charcoal">{spesa.descrizione}</p>}
          <p className="testo-sala text-b58-charcoal-soft">del {formatDate(giorno)}</p>
          {spesa.incertezza && <p className="testo-sala text-b58-ambra-dark-testo">{spesa.incertezza}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className={etichetta}>Importo €</span>
          <input inputMode="decimal" value={campi.importo} onChange={imposta("importo")} className={campo} />
        </label>
        <label>
          <span className={etichetta}>Giorno</span>
          <input type="date" value={campi.data} onChange={imposta("data")} className={`${campo} campo-data`} />
        </label>
      </div>

      <div role="group" aria-label="Per cosa">
        <p className={etichetta}>Per cosa</p>
        <div className="flex flex-wrap gap-2">
          {CATEGORIE_USCITA.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={categoria === c}
              onClick={() => setCategoria(c)}
              className={`tocco-bottone rounded-lg px-4 testo-sala ${
                categoria === c ? "bg-b58-azione text-b58-sul-colore" : "text-b58-charcoal ring-1 ring-b58-charcoal/15"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {errore && (
        <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">
          {errore}
        </p>
      )}

      <button
        type="button"
        onClick={registra}
        disabled={lavoro}
        className="tocco-bottone w-full rounded-lg bg-b58-azione px-4 testo-sala font-medium text-b58-sul-colore disabled:opacity-50"
      >
        {lavoro ? "Salvo…" : "Pagato in contanti: registra"}
      </button>
      <ConfermaDistruttiva
        etichetta="Non registrare"
        domanda="Lo tolgo, foto compresa? Nessun conto cambia."
        etichettaConferma="Sì, toglilo"
        onConferma={nonRegistrare}
        disabilitato={lavoro}
      />
    </li>
  );
}
