import { useEffect, useMemo, useState } from "react";
import { formatDate, formatEUR } from "../lib/constants";
import { controllaRate, proponiRate, RATE_MAX, RATE_MIN } from "../lib/calcoli/pagamentoARate";

// «Pagata a rate» (24/12/2026): il modulo delle rate di una fattura, per
// esempio Klarna con la carta aziendale. Ha pagato il finanziatore; la
// società lo rimborsa a rate, e le rate sommano fattura + costo extra.
//
// ⚠️ Le rate si propongono uguali, e si possono correggere a mano. Se uno
//    cambia il numero, la prima data o il costo extra, le rate si
//    ripropongono (perderebbe le correzioni a mano: lo dice la frase).
// ⚠️ Il controllo «le rate tornano» sta qui per dirlo PRIMA di premere; il
//    database rifiuta comunque rate che non sommano.
//
// Il genitore riceve in `onCambia` quello che serve a confermare:
// { rate, costoExtra, finanziatore, ok }.
export default function PagamentoARate({ idBase, dovuto, dataIniziale, onCambia, inputClass, labelClass }) {
  const [numero, setNumero] = useState("6");
  const [primaData, setPrimaData] = useState(dataIniziale);
  const [costoExtra, setCostoExtra] = useState("");
  const [finanziatore, setFinanziatore] = useState("Klarna");
  const [manuali, setManuali] = useState(null);

  // Vuoto = zero; scritto male (es. «8,5€») NON e' zero: si dice, e si blocca.
  const testoCosto = String(costoExtra).trim().replace(",", ".");
  const costoScrittoMale = testoCosto !== "" && !/^\d{1,9}(\.\d{1,2})?$/.test(testoCosto);
  const costo = costoScrittoMale ? 0 : Number(testoCosto) || 0;
  const proposte = useMemo(
    () => proponiRate({ dovuto, costoExtra: costo, numeroRate: numero, primaData }),
    [dovuto, costo, numero, primaData]
  );
  const rate = manuali ?? proposte;
  const controllo = useMemo(() => controllaRate({ rate, dovuto, costoExtra: costo }), [rate, dovuto, costo]);
  const costoValido = costo >= 0 && Math.abs(costo * 100 - Math.round(costo * 100)) < 1e-6;
  const ok = controllo.ok && costoValido && !costoScrittoMale && Number.isFinite(dovuto) && dovuto > 0;

  useEffect(() => {
    onCambia({ rate, costoExtra: costo, finanziatore, ok });
    // `onCambia` e' escluso apposta: e' un setState del genitore (stabile) e
    // includerlo rifarebbe girare l'effetto a ogni render del genitore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate, costo, finanziatore, ok]);

  const ripropone = (fn) => (e) => {
    fn(e.target.value);
    setManuali(null);
  };

  const cambiaRata = (i, campo, valore) => {
    const copia = rate.map((r) => ({ ...r }));
    copia[i][campo] = valore;
    setManuali(copia);
  };

  return (
    <div data-prova="pagamento-a-rate" className="mt-3 space-y-3">
      <p className="testo-sala text-b58-charcoal">
        Ha pagato il fornitore chi ti ha anticipato (es. Klarna) e tu lo rimborsi a rate. In prima nota
        entrano le <strong>rate</strong>, non l&apos;uscita unica: la spesa resta una sola.
      </p>
      <div className="flex flex-wrap gap-2 items-end">
        <div className="w-32">
          <label className={labelClass} htmlFor={`${idBase}-finanziatore`}>Chi ha anticipato</label>
          <input
            id={`${idBase}-finanziatore`}
            value={finanziatore}
            maxLength={60}
            onChange={(e) => setFinanziatore(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="w-24">
          <label className={labelClass} htmlFor={`${idBase}-numero`}>Quante rate</label>
          <input
            id={`${idBase}-numero`}
            type="number"
            min={RATE_MIN}
            max={RATE_MAX}
            value={numero}
            onChange={ripropone(setNumero)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={`${idBase}-prima`}>Prima rata</label>
          <input
            id={`${idBase}-prima`}
            type="date"
            value={primaData}
            onChange={ripropone(setPrimaData)}
            className={`${inputClass} campo-data`}
          />
        </div>
        <div className="w-32">
          <label className={labelClass} htmlFor={`${idBase}-extra`}>Costo extra (€)</label>
          <input
            id={`${idBase}-extra`}
            inputMode="decimal"
            value={costoExtra}
            onChange={ripropone(setCostoExtra)}
            placeholder="es. 8,54"
            aria-invalid={costoScrittoMale}
            aria-describedby={costoScrittoMale ? `${idBase}-extra-errore` : undefined}
            className={inputClass}
          />
          {costoScrittoMale && (
            <p id={`${idBase}-extra-errore`} className="testo-sala text-b58-terracotta-dark-testo" data-prova="costo-extra-errore">
              Scrivi solo numeri, per esempio 8,54.
            </p>
          )}
        </div>
      </div>

      <ul className="space-y-1" data-prova="rate-elenco">
        {rate.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="testo-sala text-b58-charcoal-soft w-16">Rata {i + 1}</span>
            <input
              type="date"
              aria-label={`Data della rata ${i + 1}`}
              value={r.data}
              onChange={(e) => cambiaRata(i, "data", e.target.value)}
              className={`${inputClass} campo-data w-40`}
            />
            <input
              inputMode="decimal"
              aria-label={`Importo della rata ${i + 1}`}
              value={r.importo}
              onChange={(e) => cambiaRata(i, "importo", e.target.value.replace(",", "."))}
              className={`${inputClass} w-28`}
            />
          </li>
        ))}
      </ul>

      {manuali && (
        <p className="testo-sala text-b58-charcoal-soft" data-prova="rate-corrette-a-mano">
          Hai corretto delle rate a mano: se cambi quante sono, la prima data o il costo extra, si
          ripropongono uguali e le correzioni si perdono.
        </p>
      )}

      <p className="testo-sala text-b58-charcoal" data-prova="rate-totale" role="status" aria-live="polite">
        Rate: <strong>{formatEUR(controllo.somma)}</strong> · dovuto {formatEUR(dovuto)}
        {costo > 0 && <> + costo extra {formatEUR(costo)}</>} = {formatEUR(controllo.atteso)}
        {rate[0]?.data && <> · la prima il {formatDate(rate[0].data)}</>}
      </p>
      {controllo.problema && (
        <p className="testo-sala text-b58-terracotta-dark-testo" data-prova="rate-problema" role="alert">
          {controllo.problema}
        </p>
      )}
      <p className="testo-sala text-b58-charcoal-soft">
        Il saldo scende solo quando una rata esce davvero; le rate di là da venire stanno fra le
        uscite attese e si abbinano all&apos;addebito della banca, una per una.
      </p>
    </div>
  );
}
