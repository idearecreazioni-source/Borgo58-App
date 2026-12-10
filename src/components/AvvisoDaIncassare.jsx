import { useEffect, useState } from "react";
import { contiDaIncassare } from "../lib/api/orders";
import { formatEUR } from "../lib/constants";
import { NON_LETTO } from "../lib/calcoli/letture";

// Prima di chiudere un mese o un anno: i conti consumati lì dentro e non ancora incassati
// finiranno nel periodo dell'incasso, e la fotografia non si rifà.
export default function AvvisoDaIncassare({ periodo }) {
  const [conti, setConti] = useState(undefined);

  useEffect(() => {
    let superata = false;
    contiDaIncassare()
      .then((l) => !superata && setConti(l))
      .catch(() => !superata && setConti(NON_LETTO));
    return () => {
      superata = true;
    };
  }, []);

  if (conti === undefined) return null;
  if (conti === NON_LETTO) {
    return (
      <p role="alert" className="testo-sala text-b58-terracotta-dark-testo mb-2">
        Non sono riuscito a controllare se ci sono conti da incassare di questo periodo.
      </p>
    );
  }
  const suoi = conti.filter((c) => String(c.serata ?? "").startsWith(periodo));
  if (!suoi.length) return null;
  const totale = suoi.reduce((s, c) => s + Number(c.importo || 0), 0);
  return (
    <p role="alert" className="testo-sala text-b58-terracotta-dark-testo mb-2">
      Attenzione: {suoi.length === 1 ? "1 conto" : `${suoi.length} conti`} di questo periodo {suoi.length === 1 ? "è" : "sono"} ancora da
      incassare ({formatEUR(totale)}). Chiudendo ora, quei soldi finiranno nel periodo in cui li incassi.
    </p>
  );
}
