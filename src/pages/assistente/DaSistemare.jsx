import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import { ConfrontoFatture, ElencoMateriali, ModuloMateriale } from "../../components/MaterialeRitirato";
import { EVENTO_DA_SISTEMARE } from "../../components/SchedaDaSistemare";
import {
  collegaMateriali,
  listFatturePerMateriali,
  listMateriali,
  listVociDelPiano,
  registraMateriale,
  togliMateriale,
} from "../../lib/api/materiali";
import {
  annotaDaSistemare,
  eliminaDaSistemare,
  listDaSistemare,
  listDaSistemareChiuse,
  segnaDaSistemare,
  urlFotoDaSistemare,
} from "../../lib/api/daSistemare";
import { preparaFoto } from "../../lib/api/assistenteFoto";
import { formatDate } from "../../lib/constants";

// «Da sistemare»: il promemoria al volo. Foto e/o due righe, «Salva», e
// basta: non si registra niente e MEMO non viene chiamato.

// Il testo non ancora salvato resta se si esce dalla pagina o il telefono la
// ricarica. Se il telefono non lo permette, si va avanti senza.
const BOZZA = "da-sistemare-bozza";
const leggiBozza = () => {
  try {
    return sessionStorage.getItem(BOZZA) ?? "";
  } catch {
    return ""; // tace: la bozza è un di più, non un dato letto dal gestionale
  }
};
const scriviBozza = (testo) => {
  try {
    sessionStorage.setItem(BOZZA, testo);
  } catch {
    // tace: senza memoria del telefono si perde solo la bozza
  }
};
export default function DaSistemare() {
  const campoFoto = useRef(null);
  // La chiave vale per UN contenuto: «Riprova» senza cambiare niente la
  // ripassa (nessun doppione). Se dopo un tentativo testo o foto cambiano è
  // un altro promemoria: chiave nuova, così non sovrascrive il primo quando
  // il database l'aveva salvato e si era persa solo la risposta.
  const chiave = useRef(crypto.randomUUID());
  const tentato = useRef(false);
  const contenutoCambiato = () => {
    setSalvato(false);
    if (!tentato.current) return;
    tentato.current = false;
    chiave.current = crypto.randomUUID();
  };
  const [testo, setTesto] = useState(leggiBozza);
  useEffect(() => scriviBozza(testo), [testo]);
  const [fotoAperte, setFotoAperte] = useState({});
  const [foto, setFoto] = useState(null);
  const [preparando, setPreparando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState("");
  const [salvato, setSalvato] = useState(false);
  const [voci, setVoci] = useState(null);
  const [erroreElenco, setErroreElenco] = useState("");
  const [chiuse, setChiuse] = useState(null);
  const [erroreChiuse, setErroreChiuse] = useState("");
  const [erroreGesto, setErroreGesto] = useState("");
  const [avviso, setAvviso] = useState("");
  // Quale voce sta cambiando: un secondo tocco non parte mentre il primo è in volo.
  const inVolo = useRef(false);
  const [occupato, setOccupato] = useState(false);

  const [materiali, setMateriali] = useState(null);
  const [vociPiano, setVociPiano] = useState([]);
  const [fatture, setFatture] = useState([]);
  const [erroreFatture, setErroreFatture] = useState("");
  const [erroreMateriali, setErroreMateriali] = useState("");
  const [aMateriale, setAMateriale] = useState(null); // id del promemoria col modulo aperto

  const ricarica = useCallback(() => {
    setErroreMateriali("");
    const roba = Promise.all([listMateriali(), listVociDelPiano()])
      .then(([m, v]) => {
        setMateriali(m);
        setVociPiano(v);
      })
      .catch((e) => setErroreMateriali(e.message));
    setErroreElenco("");
    const aperte = listDaSistemare()
      .then(setVoci)
      .catch((e) => setErroreElenco(e.message));
    setErroreChiuse("");
    const fatte = listDaSistemareChiuse()
      .then(setChiuse)
      .catch((e) => setErroreChiuse(e.message));
    // A parte: se le fatture non si leggono, il materiale si usa lo stesso.
    setErroreFatture("");
    const conti = listFatturePerMateriali()
      .then(setFatture)
      .catch((e) => setErroreFatture(e.message));
    return Promise.all([aperte, fatte, roba, conti]);
  }, []);
  useEffect(() => {
    ricarica();
    window.addEventListener(EVENTO_DA_SISTEMARE, ricarica);
    return () => window.removeEventListener(EVENTO_DA_SISTEMARE, ricarica);
  }, [ricarica]);

  const scegli = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrore("");
    setPreparando(true);
    try {
      const pronta = await preparaFoto(file);
      contenutoCambiato();
      setFoto(pronta);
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
    tentato.current = true;
    try {
      await annotaDaSistemare({ chiave: chiave.current, testo, pronta: foto });
      chiave.current = crypto.randomUUID();
      tentato.current = false;
      setTesto("");
      setFoto(null);
      setSalvato(true);
      ricarica();
    } catch (err) {
      if (/poi chiuso/.test(err.message)) {
        // Quello era già salvato e chiuso: il prossimo «Salva» ne fa uno nuovo.
        chiave.current = crypto.randomUUID();
        tentato.current = false;
        setErrore(err.message);
      } else {
        setErrore(`Non sono sicuro di aver salvato: ${err.message}`);
      }
      // Se il database l'aveva preso lo stesso, si vede nell'elenco.
      ricarica();
    } finally {
      setSalvando(false);
    }
  };

  // La foto si apre dentro la pagina: niente finestre nuove da cui non si
  // torna indietro sul telefono.
  const apriFoto = async (voce) => {
    try {
      const url = await urlFotoDaSistemare(voce.foto_path);
      setFotoAperte((f) => ({ ...f, [voce.id]: url }));
    } catch (err) {
      setErroreElenco(err.message);
    }
  };

  const gesto = async (fai, fatto) => {
    if (inVolo.current) return;
    inVolo.current = true;
    setOccupato(true);
    setErroreGesto("");
    setAvviso("");
    try {
      const esito = await fai();
      setAvviso(esito?.fotoRimasta ?? fatto);
    } catch (err) {
      setErroreGesto(err.message);
    } finally {
      // I pulsanti si riattivano solo con l'elenco nuovo a schermo: un secondo
      // tocco non cade sulla scheda vecchia o su quella scivolata sotto il dito.
      await ricarica();
      inVolo.current = false;
      setOccupato(false);
    }
  };

  const materialeDi = (v) => materiali?.find((m) => m.da_sistemare_id === v.id);

  // Di quale promemoria si parla: data e prime parole.
  const nome = (v) =>
    `promemoria del ${formatDate(v.creata_il)}${v.testo ? ` «${v.testo.slice(0, 40)}»` : ""}`;

  const fotoDi = (v) => (
    <>
      {v.foto_path && !fotoAperte[v.id] && (
        <button
          type="button"
          onClick={() => apriFoto(v)}
          aria-label={`Guarda la foto del ${formatDate(v.creata_il)}`}
          className="tocco-inline testo-sala underline"
        >
          Guarda la foto
        </button>
      )}
      {fotoAperte[v.id] && (
        <img
          src={fotoAperte[v.id]}
          alt={`Foto del promemoria del ${formatDate(v.creata_il)}`}
          className="mt-2 max-w-full rounded-md border border-stone-300"
        />
      )}
    </>
  );

  const bottone = "tocco-bottone testo-sala rounded-lg border border-b58-charcoal/20 px-4 text-b58-charcoal disabled:opacity-50";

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
          onChange={scegli}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => campoFoto.current?.click()}
          disabled={preparando || salvando}
          className="tocco-azione testo-sala-lontano w-full rounded-xl border border-stone-300 px-4 py-2 font-medium text-b58-charcoal disabled:opacity-50"
        >
          {preparando ? "Preparo la foto…" : foto ? "📷 Cambia la foto" : "📷 Foto"}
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
              onClick={() => {
                contenutoCambiato();
                setFoto(null);
              }}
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
              contenutoCambiato();
              setTesto(e.target.value);
            }}
            readOnly={salvando}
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
          {errore}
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
        <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">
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
              <p className="testo-sala text-b58-charcoal-soft">{formatDate(v.creata_il)}</p>
              {v.testo && <p className="testo-sala whitespace-pre-wrap break-words text-b58-charcoal">{v.testo}</p>}
              {fotoDi(v)}
              <div className="mt-2 flex flex-wrap gap-2">
                {/* Con del materiale segnato MEMO non si offre: lo stesso buono
                    diventerebbe anche una spesa. */}
                {v.testo && materiali && !materialeDi(v) && (
                  <Link
                    to="/detta"
                    state={{ da: "/da-sistemare", promemoria: { id: v.id, testo: v.testo } }}
                    aria-label={`Sistema con MEMO: ${nome(v)}`}
                    className={`${bottone} inline-flex items-center`}
                  >
                    Sistema con MEMO
                  </Link>
                )}
                {v.foto_path && materiali && !materialeDi(v) && (
                  <Link
                    to="/fotografa"
                    state={{ promemoria: { id: v.id, testo: v.testo, foto_path: v.foto_path } }}
                    aria-label={`Fai leggere la foto a MEMO: ${nome(v)}`}
                    className={`${bottone} inline-flex items-center`}
                  >
                    Leggi la foto con MEMO
                  </Link>
                )}
                {v.testo && v.foto_path && (
                  <p className="testo-sala w-full text-b58-charcoal-soft">
                    Se è una spesa usa solo uno dei due, meglio la foto: con tutti e due verrebbe
                    scritta due volte.
                  </p>
                )}
                <button
                  type="button"
                  disabled={occupato || !materiali}
                  aria-expanded={aMateriale === v.id}
                  aria-label={`${materialeDi(v) ? "Correggi il materiale" : "È materiale ritirato"}: ${nome(v)}`}
                  onClick={() => setAMateriale((id) => (id === v.id ? null : v.id))}
                  className={bottone}
                >
                  {materialeDi(v) ? "Correggi il materiale" : "È materiale ritirato"}
                </button>
                <button
                  type="button"
                  disabled={occupato}
                  aria-label={`Fatta: ${nome(v)}`}
                  onClick={() => gesto(() => segnaDaSistemare(v.id, "sistemata"), "Segnata come fatta.")}
                  className={bottone}
                >
                  Fatta
                </button>
                {!materialeDi(v) && (
                  <button
                    type="button"
                    disabled={occupato}
                    aria-label={`Ignora: ${nome(v)}`}
                    onClick={() => gesto(() => segnaDaSistemare(v.id, "ignorata"), "Ignorata.")}
                    className={bottone}
                  >
                    Ignora
                  </button>
                )}
              </div>
              {aMateriale === v.id && (
                <ModuloMateriale
                  promemoria={v}
                  iniziale={materialeDi(v)}
                  voci={vociPiano}
                  occupato={occupato}
                  onAnnulla={() => setAMateriale(null)}
                  onSalva={(dati) =>
                    gesto(async () => {
                      await registraMateriale(dati);
                      setAMateriale(null);
                    }, "Materiale segnato. Non è una spesa: la cassa non si muove.")
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {erroreMateriali && (
        <p role="alert" className="testo-sala mt-6 text-b58-terracotta-dark-testo">
          Non sono riuscito a leggere il materiale ritirato: {erroreMateriali}{" "}
          <button type="button" onClick={ricarica} className="tocco-inline underline">
            Riprova
          </button>
        </p>
      )}
      <ElencoMateriali
        materiali={materiali}
        voci={vociPiano}
        occupato={occupato}
        fatture={fatture}
        onSalva={(dati) => gesto(() => registraMateriale(dati), "Materiale corretto.")}
        onCollega={(ids, fatturaId) =>
          gesto(() => collegaMateriali(ids, fatturaId), "Collegato alla fattura. La cassa non si muove.")
        }
        onTogli={(id) => gesto(() => togliMateriale(id), "Tolto. Il promemoria è tornato fra le aperte.")}
      />

      {erroreFatture && (
        <p role="alert" className="testo-sala mt-6 text-b58-terracotta-dark-testo">
          Non sono riuscito a leggere le fatture: {erroreFatture}{" "}
          <button type="button" onClick={ricarica} className="tocco-inline underline">
            Riprova
          </button>
        </p>
      )}
      <ConfrontoFatture
        materiali={materiali}
        fatture={fatture}
        occupato={occupato}
        onScollega={(id) => gesto(() => collegaMateriali([id], null), "Scollegato dalla fattura.")}
      />

      {/* Fissi in basso: si vedono da qualunque punto dell'elenco. */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-20 mx-auto max-w-xl">
        {erroreGesto && (
          <p role="alert" className="testo-sala rounded-lg border border-stone-300 bg-white p-3 text-b58-terracotta-dark-testo">
            {erroreGesto}
          </p>
        )}
        <p role="status" className={avviso ? "testo-sala rounded-lg border border-stone-300 bg-white p-3 text-b58-charcoal" : ""}>
          {avviso}
        </p>
      </div>

      {erroreChiuse && (
        <p role="alert" className="testo-sala mt-6 text-b58-terracotta-dark-testo">
          Non sono riuscito a leggere quelle fatte e ignorate: {erroreChiuse}{" "}
          <button type="button" onClick={ricarica} className="tocco-inline underline">
            Riprova
          </button>
        </p>
      )}
      {chiuse && chiuse.length > 0 && (
        <>
          <h2 className="font-display text-xl text-b58-charcoal mt-8 mb-2">Ultime fatte e ignorate</h2>
          <ul className="space-y-2">
            {chiuse.map((v) => (
              <li key={v.id} className="rounded-lg border border-stone-200 p-3">
                <p className="testo-sala text-b58-charcoal-soft">
                  {v.stato === "sistemata" ? "Fatta" : "Ignorata"} il {formatDate(v.chiusa_il)}
                </p>
                {v.testo && (
                  <p className="testo-sala whitespace-pre-wrap break-words text-b58-charcoal">{v.testo}</p>
                )}
                {fotoDi(v)}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={occupato}
                    aria-label={`Riapri: ${nome(v)}`}
                    onClick={() => gesto(() => segnaDaSistemare(v.id, "aperta"), "Riaperta.")}
                    className={bottone}
                  >
                    Riapri
                  </button>
                  {materialeDi(v) ? (
                    <p className="testo-sala w-full text-b58-charcoal-soft">
                      Ha del materiale segnato: per eliminarlo togli prima quello.
                    </p>
                  ) : (
                    <ConfermaDistruttiva
                      domanda={`Elimino il ${nome(v)}${v.foto_path ? " e la sua foto" : ""}? Non si recupera.`}
                      disabilitato={occupato}
                      onConferma={() => gesto(() => eliminaDaSistemare(v.id), "Eliminata.")}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
