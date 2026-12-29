import { useCallback, useEffect, useState } from "react";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import { aggiornaScadenzaPrevista, chiudiScadenzaPrevista, listScadenzePreviste } from "../../lib/api/cash";
import { cancellaRata, creaRate, registraConCarta, registraDiCasa } from "../../lib/api/contiDiCasa";
import { leggiImporto } from "../../lib/calcoli/contiDiCasa";
import { dividiInRate, quandoScade } from "../../lib/calcoli/rateDiCasa";
import { formatDate, formatEUR, oggiLocale } from "../../lib/constants";

const CATEGORIA_RATE = "Casa e bollette";
const RATE_ALL_INIZIO = 3;
const RATE_MASSIME = 60;

const campo =
  "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
const etichetta = "block testo-sala font-medium text-b58-charcoal-soft mb-1";
const bottone = (acceso) =>
  `tocco-bottone rounded-lg px-4 testo-sala font-medium disabled:opacity-50 ${
    acceso ? "bg-b58-azione text-b58-sul-colore" : "text-b58-charcoal ring-1 ring-b58-charcoal/15"
  }`;

function Campo({ nome, ...input }) {
  return (
    <label className="block">
      <span className={etichetta}>{nome}</span>
      <input {...input} className={`${campo} ${input.type === "date" ? "campo-data" : ""}`} />
    </label>
  );
}

function Errore({ testo }) {
  if (!testo) return null;
  return (
    <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">
      {testo}
    </p>
  );
}

export default function RateDiCasa({ entityId, onPagata }) {
  const [rate, setRate] = useState(null);
  const [errore, setErrore] = useState("");
  const [nuova, setNuova] = useState(false);
  const [aperta, setAperta] = useState(null);
  const [tutte, setTutte] = useState(false);
  const [lavoro, setLavoro] = useState(false);

  const rileggi = useCallback(async () => {
    try {
      // Solo le rate nate qui: una scadenza che si ripete, segnata a MEMO, non si
      // chiude con «Pagata» (finirebbe per sempre).
      const tutteLeScadenze = await listScadenzePreviste(entityId);
      setRate(tutteLeScadenze.filter((s) => s.ogni_mesi === 0 && s.mezzo === "cassa"));
    } catch (e) {
      setErrore(`Non riesco a leggere le rate: ${e.message}`);
    }
  }, [entityId]);

  useEffect(() => {
    rileggi();
  }, [rileggi]);

  const oggi = oggiLocale();

  const paga = async (r, carta) => {
    if (lavoro) return;
    setLavoro(true);
    setErrore("");
    const spesa = {
      entityId,
      importo: Number(r.importo),
      data: oggiLocale(),
      nota: r.descrizione,
      categoria: CATEGORIA_RATE,
      rata: r.id,
    };
    try {
      if (carta) await registraConCarta(spesa);
      else await registraDiCasa({ ...spesa, direction: "uscita", mezzo: "cassa" });
    } catch (e) {
      setErrore(e.message);
      setLavoro(false);
      return;
    }
    try {
      await chiudiScadenzaPrevista(r.id);
      // Via subito: se la rilettura fallisce non deve restare da ripagare.
      setRate((elenco) => elenco.filter((x) => x.id !== r.id));
    } catch (e) {
      setErrore(`La spesa è nei conti, ma la rata risulta ancora da pagare (${e.message}): non ripremere «Pagata», cancella la rata.`);
    }
    setAperta(null);
    await rileggi();
    setLavoro(false);
    await onPagata();
  };

  const cancella = async (id) => {
    setErrore("");
    try {
      await cancellaRata(id);
      setAperta(null);
      await rileggi();
    } catch (e) {
      setErrore(e.message);
    }
  };

  const mostrate = tutte ? rate ?? [] : (rate ?? []).slice(0, RATE_ALL_INIZIO);
  const daPagare = (rate ?? []).reduce((t, r) => t + Math.round(Number(r.importo) * 100), 0) / 100;

  return (
    <section className="rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-4 space-y-3" aria-label="Bollette a rate">
      <h2 className="font-semibold text-b58-charcoal">Bollette a rate</h2>
      {rate?.length > 0 && <p className="text-b58-charcoal-soft">Ancora da pagare: {formatEUR(daPagare)}</p>}

      {mostrate.length > 0 && (
        <ul className="divide-y divide-b58-charcoal/10">
          {mostrate.map((r) => (
            <li key={r.id} className="py-1">
              <button
                type="button"
                aria-expanded={aperta === r.id}
                onClick={() => setAperta(aperta === r.id ? null : r.id)}
                className="tocco-bottone w-full flex items-center justify-between gap-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-b58-charcoal">{r.descrizione}</span>
                  <span className={`block ${r.scade_il < oggi ? "text-b58-terracotta-dark-testo" : "text-b58-charcoal-soft"}`}>
                    {formatDate(r.scade_il)} · {quandoScade(r.scade_il, oggi)}
                  </span>
                </span>
                <span className="shrink-0 font-medium text-b58-charcoal">{formatEUR(r.importo)}</span>
              </button>
              {aperta === r.id && (
                <div className="pb-2 space-y-3">
                  <div className="grid gap-2">
                    <button type="button" disabled={lavoro} onClick={() => paga(r, false)} className={bottone(true)}>
                      Pagata in contanti
                    </button>
                    <button type="button" disabled={lavoro} onClick={() => paga(r, true)} className={bottone(false)}>
                      Pagata con carta c/c
                    </button>
                  </div>
                  <CorrezioneRata
                    rata={r}
                    onFatto={async () => {
                      setAperta(null);
                      await rileggi();
                    }}
                  />
                  <ConfermaDistruttiva
                    etichetta="Cancella la rata"
                    domanda={`Cancello ${r.descrizione} di ${formatEUR(r.importo)}?`}
                    cosaSparisce="La rata sparisce da quelle da pagare. I conti non cambiano."
                    etichettaConferma="Sì, cancella"
                    onConferma={() => cancella(r.id)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {!tutte && rate?.length > RATE_ALL_INIZIO && (
        <button type="button" onClick={() => setTutte(true)} className={`w-full ${bottone(false)}`}>
          Mostra tutte le rate ({rate.length})
        </button>
      )}

      <Errore testo={errore} />

      <button type="button" aria-expanded={nuova} onClick={() => setNuova(!nuova)} className={`w-full ${bottone(nuova)}`}>
        Ho rateizzato una bolletta
      </button>
      {nuova && (
        <NuovaRateazione
          entityId={entityId}
          onFatto={async () => {
            setNuova(false);
            setTutte(true);
            await rileggi();
          }}
        />
      )}
    </section>
  );
}

function NuovaRateazione({ entityId, onFatto }) {
  const [form, setForm] = useState({ nome: "", totale: "", quante: "", prima: "" });
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState("");
  const imposta = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const invia = async (e) => {
    e.preventDefault();
    if (salvando) return;
    const totale = leggiImporto(form.totale);
    const quante = Number(form.quante);
    if (!form.nome.trim()) return setErrore("Scrivi che bolletta è.");
    if (!totale) return setErrore("Scrivi il totale, per esempio 240,00.");
    if (!Number.isInteger(quante) || quante < 2 || quante > RATE_MASSIME || totale * 100 < quante) {
      return setErrore(`Scrivi quante rate: da 2 a ${RATE_MASSIME}.`);
    }
    if (!form.prima) return setErrore("Scegli il giorno della prima rata.");
    setSalvando(true);
    setErrore("");
    try {
      await creaRate(entityId, dividiInRate({ nome: form.nome, totale, quante, prima: form.prima }));
    } catch (err) {
      setErrore(err.message);
      setSalvando(false);
      return;
    }
    await onFatto();
  };

  return (
    <form onSubmit={invia} className="space-y-3">
      <Campo nome="Che bolletta" type="text" value={form.nome} onChange={imposta("nome")} />
      <Campo nome="Totale €" type="text" inputMode="decimal" value={form.totale} onChange={imposta("totale")} />
      <Campo nome="Quante rate" type="text" inputMode="numeric" value={form.quante} onChange={imposta("quante")} />
      <Campo nome="Prima rata il" type="date" value={form.prima} onChange={imposta("prima")} />
      <p className="text-b58-charcoal-soft">Una al mese. Importi e date si possono correggere dopo.</p>
      <Errore testo={errore} />
      <button type="submit" disabled={salvando} className={`w-full ${bottone(true)}`}>
        {salvando ? "Salvo…" : "Crea le rate"}
      </button>
    </form>
  );
}

function CorrezioneRata({ rata, onFatto }) {
  const [form, setForm] = useState({ importo: String(rata.importo).replace(".", ","), scadeIl: rata.scade_il });
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState("");
  const imposta = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const invia = async (e) => {
    e.preventDefault();
    if (salvando) return;
    const importo = leggiImporto(form.importo);
    if (!importo) return setErrore("Scrivi un importo, per esempio 40,00.");
    if (!form.scadeIl) return setErrore("Scegli il giorno.");
    setSalvando(true);
    setErrore("");
    try {
      await aggiornaScadenzaPrevista(rata.id, { importo, scadeIl: form.scadeIl });
    } catch (err) {
      setErrore(err.message);
      setSalvando(false);
      return;
    }
    await onFatto();
  };

  return (
    <form onSubmit={invia} className="space-y-3">
      <Campo nome="Importo della rata €" type="text" inputMode="decimal" value={form.importo} onChange={imposta("importo")} />
      <Campo nome="Scade il" type="date" value={form.scadeIl} onChange={imposta("scadeIl")} />
      <Errore testo={errore} />
      <button type="submit" disabled={salvando} className={`w-full ${bottone(false)}`}>
        {salvando ? "Salvo…" : "Correggi la rata"}
      </button>
    </form>
  );
}
