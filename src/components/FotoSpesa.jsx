import { useEffect, useState } from "react";
import { urlFotoSpesa } from "../lib/api/speseDaCollocare";

/** La foto di una spesa non ancora collocata, piccola, apribile. */
export default function FotoSpesa({ path, indirizzo = urlFotoSpesa }) {
  const [url, setUrl] = useState(null);
  const [errore, setErrore] = useState(false);
  useEffect(() => {
    let vivo = true;
    // SILENZIO MOTIVATO: non tace — l'errore accende «La foto non si apre»
    // al posto della foto.
    indirizzo(path)
      .then((u) => vivo && setUrl(u))
      .catch(() => vivo && setErrore(true));
    return () => {
      vivo = false;
    };
  }, [path, indirizzo]);
  if (errore) return <p className="testo-sala text-b58-ambra-dark-testo">La foto non si apre.</p>;
  if (!url) return <p className="testo-sala text-b58-charcoal-soft">Apro la foto…</p>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block w-28 shrink-0">
      <img src={url} alt="La foto della spesa" className="h-28 w-28 rounded-md object-cover ring-1 ring-b58-charcoal/15" />
    </a>
  );
}
