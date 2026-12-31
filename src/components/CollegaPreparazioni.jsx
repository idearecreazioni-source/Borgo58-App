import { useEffect, useState } from "react";
import { collegaPreparazione, listCollegate, scollegaPreparazione } from "../lib/api/preparazioniCollegate";
import { quantoServe } from "../lib/calcoli/preparazioni";
import { quantitaDalCampo } from "../lib/calcoli/bozzeRicetta";

// Collegare una preparazione «per cucinare» (27/12/2026): si vede nella scheda
// e conta per gli allergeni, ma non per il costo né per il magazzino.

const campo = "tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 text-b58-charcoal";
const VUOTO = { preparazione_id: "", quantita: "", unita: "g", uso: "" };

export default function CollegaPreparazioni({ recipeId, preparazioni, unita, onCambiato }) {
  const [collegate, setCollegate] = useState([]);
  const [form, setForm] = useState(VUOTO);
  const [errore, setErrore] = useState("");
  const [salvo, setSalvo] = useState(false);

  const rileggi = () => listCollegate(recipeId).then(setCollegate);

  useEffect(() => {
    setErrore("");
    rileggi().catch((e) => setErrore(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipeId]);

  const esegui = async (gesto) => {
    setErrore("");
    setSalvo(true);
    try {
      await gesto();
      await rileggi();
      await onCambiato?.();
    } catch (e) {
      setErrore(e.message);
    } finally {
      setSalvo(false);
    }
  };

  const collega = () => {
    const scritto = form.quantita.trim();
    const quantita = scritto === "" ? null : quantitaDalCampo(scritto);
    if (scritto !== "" && !(quantita > 0)) {
      setErrore("La quantità va scritta come numero maggiore di zero, oppure lasciata vuota.");
      return;
    }
    esegui(async () => {
      await collegaPreparazione(recipeId, {
        preparazione_id: form.preparazione_id,
        uso: form.uso.trim() || null,
        quantita,
        unita: quantita === null ? null : form.unita,
        posizione: collegate.length,
      });
      setForm(VUOTO);
    });
  };

  const scegli = (chiave) => (e) => setForm((f) => ({ ...f, [chiave]: e.target.value }));

  return (
    <div className="print:hidden mb-4 rounded-lg border border-b58-charcoal/10 bg-b58-campo/60 p-3">
      <h3 className="font-medium text-b58-charcoal">Preparazioni collegate per cucinare</h3>
      <p className="mb-2 testo-sala text-b58-charcoal-soft">
        Si aprono nella scheda. Non contano nel costo né nel magazzino. Se sai quanta ne serve, aggiungila fra gli
        ingredienti: conta nel costo.
      </p>
      {errore && <p className="mb-2 testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      {collegate.length > 0 && (
        <ul className="mb-2 divide-y divide-b58-charcoal/10">
          {collegate.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-1">
              <span className="text-b58-charcoal">
                {c.preparazione?.name}
                <span className="testo-sala text-b58-charcoal-soft">
                  {" "}
                  {[quantoServe(c.quantita, c.unita), c.uso].filter(Boolean).join(" ")}
                </span>
              </span>
              <button
                type="button"
                disabled={salvo}
                aria-label={`Scollega ${c.preparazione?.name}`}
                onClick={() => esegui(() => scollegaPreparazione(c.id))}
                className="tocco-bottone shrink-0 testo-sala text-b58-charcoal-soft"
              >
                Scollega
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Preparazione da collegare"
          value={form.preparazione_id}
          onChange={scegli("preparazione_id")}
          className={`${campo} min-w-[12rem] flex-1`}
        >
          <option value="">Scegli la preparazione…</option>
          {preparazioni
            .filter((p) => p.id !== recipeId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
        <input
          aria-label="Quantità della preparazione"
          inputMode="decimal"
          placeholder="quanto"
          value={form.quantita}
          onChange={scegli("quantita")}
          className={`${campo} w-24`}
        />
        <select aria-label="Unità della preparazione" value={form.unita} onChange={scegli("unita")} className={campo}>
          {unita.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
        <input
          aria-label="Uso nel piatto"
          placeholder="uso (es. per mantecare)"
          value={form.uso}
          onChange={scegli("uso")}
          className={`${campo} min-w-[12rem] flex-1`}
        />
        <button
          type="button"
          disabled={salvo || !form.preparazione_id}
          onClick={collega}
          className="tocco-campo rounded-lg bg-b58-azione px-4 py-2 text-b58-sul-colore disabled:opacity-60"
        >
          Collega
        </button>
      </div>
    </div>
  );
}
