import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { creaBozzaManuale, promuoviBozza } from "../lib/api/bozzeRicetta";
import { aggiungiCommento } from "../lib/api/commentiBozza";
import { nuovoGesto } from "../lib/calcoli/bozzeRicetta";
import { senzaInglese } from "../lib/calcoli/erroriDiRete";

const campo = "tocco-bottone min-w-0 flex-1 rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala-grande";

/** Un'idea in due campi: titolo e primo commento. */
export default function NuovaIspirazione() {
  const navigate = useNavigate();
  const [titolo, setTitolo] = useState("");
  const [commento, setCommento] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState("");
  // La bozza nata a metà: si apre quella, non se ne crea una seconda.
  const [giaCreata, setGiaCreata] = useState(null);

  const crea = async (e) => {
    e.preventDefault();
    if (!titolo.trim() || inCorso || giaCreata) return;
    setInCorso(true);
    setErrore("");
    let id = null;
    try {
      id = await creaBozzaManuale(titolo.trim());
      await promuoviBozza(id, "ispirazione", nuovoGesto());
      if (commento.trim()) await aggiungiCommento(id, commento.trim());
      navigate(`/ricettario/bozze/${id}`);
    } catch (err) {
      const frase = senzaInglese(err, "salvare l'ispirazione");
      setErrore(id ? `${frase} La bozza però c'è già: aprila da qui sotto.` : frase);
      setGiaCreata(id);
      setInCorso(false);
    }
  };

  return (
    <form onSubmit={crea} className="mb-4 flex flex-wrap gap-2">
      <input aria-label="Titolo dell'ispirazione" placeholder="Nuova ispirazione: titolo" value={titolo} onChange={(e) => setTitolo(e.target.value)} className={campo} />
      <input aria-label="Primo commento" placeholder="primo commento" maxLength={2000} value={commento} onChange={(e) => setCommento(e.target.value)} className={campo} />
      <button type="submit" disabled={!titolo.trim() || inCorso || !!giaCreata} className="tocco-bottone rounded-lg border border-b58-charcoal/20 px-4 testo-sala disabled:opacity-50">
        Salva l'idea
      </button>
      {errore && <p role="alert" className="basis-full testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      {giaCreata && (
        <Link className="tocco-inline underline testo-sala" to={`/ricettario/bozze/${giaCreata}`}>
          Apri la bozza
        </Link>
      )}
    </form>
  );
}
