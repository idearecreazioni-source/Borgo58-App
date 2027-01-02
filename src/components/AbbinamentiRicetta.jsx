import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { aggiornaAbbinamento, aggiungiAbbinamento, listAbbinamenti, togliAbbinamento } from "../lib/api/abbinamenti";
import { listRecipes } from "../lib/api/recipes";
import { senzaInglese } from "../lib/calcoli/erroriDiRete";
import ConfermaDistruttiva from "./ConfermaDistruttiva";

const campo = "tocco-bottone min-w-0 rounded-lg border border-b58-charcoal/15 bg-b58-campo px-2 testo-sala text-b58-charcoal";

/** Con che cosa sta bene: si vede da tutte e due le schede. Solo per il titolare, non si stampa. */
export default function AbbinamentiRicetta({ recipeId, tipo, modificabile = false }) {
  const latoPreparazione = tipo === "preparazione";
  const [righe, setRighe] = useState([]);
  const [scelte, setScelte] = useState([]);
  const [altro, setAltro] = useState("");
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState("");
  const [inCorso, setInCorso] = useState(false);

  const carica = useCallback(async () => {
    try {
      setRighe(await listAbbinamenti(recipeId, latoPreparazione));
      setErrore("");
    } catch (e) {
      setErrore(senzaInglese(e, "leggere gli abbinamenti"));
    }
  }, [recipeId, latoPreparazione]);
  useEffect(() => {
    carica();
  }, [carica]);

  useEffect(() => {
    if (!modificabile) return undefined;
    let vivo = true;
    Promise.resolve()
      .then(() => listRecipes(latoPreparazione ? {} : { tipo: "preparazione" }))
      // Dal lato della preparazione si abbina tutto ciò che si serve: piatti e finger.
      .then((r) => vivo && setScelte((r ?? []).filter((x) => !latoPreparazione || x.recipe_type !== "preparazione")))
      .catch((e) => vivo && setErrore(senzaInglese(e, "leggere le ricette da abbinare")));
    return () => {
      vivo = false;
    };
  }, [modificabile, latoPreparazione]);

  const gesto = async (azione) => {
    setInCorso(true);
    try {
      await azione();
      await carica();
      return true;
    } catch (e) {
      setErrore(e?.code === "23505" ? "Questi due sono già abbinati." : senzaInglese(e, "salvare l'abbinamento"));
      return false;
    } finally {
      setInCorso(false);
    }
  };

  if (!modificabile && !righe.length && !errore) return null;
  const gia = new Set(righe.map((r) => r.altro?.id));

  return (
    <section className="print:hidden space-y-2">
      <h3 className="testo-sala-grande font-medium text-b58-charcoal">
        {latoPreparazione ? "Sta bene con questi piatti" : "Preparazioni che ci stanno bene"}
      </h3>
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      <ul className="divide-y divide-b58-charcoal/10">
        {righe.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 py-1 testo-sala text-b58-charcoal">
            <Link className="tocco-inline underline" to={`/ricettario/ricette/${r.altro?.id}`}>{r.altro?.name}</Link>
            <span className="text-b58-charcoal-soft">
              {r.stato === "provato" ? "provato" : "idea"}
              {r.nota ? ` · ${r.nota}` : ""}
            </span>
            {modificabile && (
              <>
                <button
                  type="button"
                  disabled={inCorso}
                  className={campo}
                  onClick={() => gesto(() => aggiornaAbbinamento(r.id, { stato: r.stato === "provato" ? "idea" : "provato" }))}
                >
                  {r.stato === "provato" ? "Torna idea" : "L'ho provato"}
                </button>
                <ConfermaDistruttiva
                  etichetta="Togli"
                  domanda={`Togliere l'abbinamento con «${r.altro?.name}»?`}
                  etichettaConferma="Sì, togli"
                  disabilitato={inCorso}
                  onConferma={() => gesto(() => togliAbbinamento(r.id))}
                />
              </>
            )}
          </li>
        ))}
      </ul>
      {modificabile && (
        <div className="flex flex-wrap gap-2">
          <select aria-label="Da abbinare" value={altro} onChange={(e) => setAltro(e.target.value)} className={campo}>
            <option value="">{latoPreparazione ? "Scegli un piatto…" : "Scegli una preparazione…"}</option>
            {scelte.filter((s) => s.id !== recipeId && !gia.has(s.id)).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            aria-label="Nota sull'abbinamento"
            placeholder="nota (facoltativa)"
            maxLength={500}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className={`${campo} flex-1`}
          />
          <button
            type="button"
            disabled={inCorso || !altro}
            className={`${campo} disabled:opacity-50`}
            onClick={async () => {
              const dati = latoPreparazione
                ? { preparazione_id: recipeId, piatto_id: altro }
                : { preparazione_id: altro, piatto_id: recipeId };
              if (await gesto(() => aggiungiAbbinamento({ ...dati, nota: nota.trim() || null }))) {
                setAltro("");
                setNota("");
              }
            }}
          >
            Abbina
          </button>
        </div>
      )}
    </section>
  );
}
