import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import FotoSpesa from "../../components/FotoSpesa";
import {
  CATEGORIE_ENTRATA,
  CATEGORIE_USCITA,
  PENSIONE,
  SALDO_INIZIALE,
  leggiImporto,
  rataDi,
  riepilogoMese,
  righeDaMostrare,
  saldi,
  ultimaPensione,
} from "../../lib/calcoli/contiDiCasa";
import { fraseMovimentoDaCollocare } from "../../lib/calcoli/daCollocare";
import { INDIRIZZO_MEMO } from "../../lib/calcoli/ritornoMemo";
import { formatDate, formatEUR, oggiLocale } from "../../lib/constants";
import { DI_CASA } from "./archivi";
import FotografaScontrino from "./FotografaScontrino";
import RateDiCasa from "./RateDiCasa";
import RigaScontrino from "./RigaScontrino";
import useStoriaNegozi from "./useStoriaNegozi";

const GESTI = [
  { id: "uscita", etichetta: "Ho speso" },
  { id: "prelievo", etichetta: "Ho prelevato" },
  { id: "pensione", etichetta: "È arrivata la pensione" },
];
const RIGHE_ALL_INIZIO = 20;
const SCONTRINI_IN_VISTA = 3;

const campo =
  "w-full tocco-campo rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta";
const etichettaCampo = "block testo-sala font-medium text-b58-charcoal-soft mb-1";
const scheda = "rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-4";
const bottone = (acceso) =>
  `tocco-bottone rounded-lg px-4 testo-sala font-medium ${
    acceso ? "bg-b58-azione text-b58-sul-colore" : "text-b58-charcoal ring-1 ring-b58-charcoal/15"
  }`;

export default function ContiDiCasa({ archivio = DI_CASA }) {
  const [entityId, setEntityId] = useState("");
  const [movimenti, setMovimenti] = useState(null);
  const [errore, setErrore] = useState("");
  const [gesto, setGesto] = useState(null);
  const [aperta, setAperta] = useState(null);
  const [tutte, setTutte] = useState(false);
  // Le spese fotografate o dette a MEMO che non sono ancora nei conti.
  const [inAttesa, setInAttesa] = useState([]);
  const [avviso, setAvviso] = useState("");
  const [storia, ricorda] = useStoriaNegozi(true, archivio.scontrini.storia);
  // Cambia quando una rata torna da pagare, per farla rileggere.
  const [giroRate, setGiroRate] = useState(0);

  const rileggiScontrini = useCallback(
    () =>
      archivio.scontrini
        .leggi()
        .then(setInAttesa)
        .catch((e) => setErrore(`Non so se ci sono spese da mettere nei conti: ${e.message}`)),
    [archivio],
  );
  useEffect(() => {
    rileggiScontrini();
  }, [rileggiScontrini]);

  const rileggi = useCallback(
    async (id) => {
      setMovimenti(await archivio.movimenti(id));
      setErrore("");
    },
    [archivio],
  );

  useEffect(() => {
    archivio
      .apri()
      .then((id) => {
        setEntityId(id);
        return rileggi(id);
      })
      .catch((e) => setErrore(e.message));
  }, [archivio, rileggi]);

  if (!movimenti) {
    return (
      <p className="testo-sala text-b58-charcoal-soft" role={errore ? "alert" : "status"}>
        {errore || "Caricamento…"}
      </p>
    );
  }

  const oggi = oggiLocale();
  const quanto = saldi(movimenti, oggi);
  const mese = riepilogoMese(movimenti, oggi);
  const righe = righeDaMostrare(movimenti);

  // Dopo un salvataggio riuscito la rilettura può fallire da sola: non va detto
  // come errore di salvataggio, o si registrerebbe due volte.
  const dopoLaScrittura = async () => {
    setGesto(null);
    setAperta(null);
    try {
      await rileggi(entityId);
    } catch (e) {
      setErrore(`Salvato. Non riesco a rileggere i conti (${e.message}): riapri la pagina, non ripetere.`);
    }
  };

  // Uno scontrino confermato o tolto: i conti si rileggono senza chiudere il
  // modulo che si sta compilando.
  // Un avviso non ne cancella un altro: quello di prima può riguardare i soldi.
  const aggiungiAvviso = (testo) => testo && setAvviso((a) => [a, testo].filter(Boolean).join(" "));
  const scontrinoTolto = (id, esito) => {
    setInAttesa((a) => a.filter((s) => s.id !== id));
    aggiungiAvviso(esito?.fotoRimasta);
  };
  const scontrinoRegistrato = async (id, _dove, fotoRimasta, avvisoCarta) => {
    setInAttesa((a) => a.filter((s) => s.id !== id));
    const foto = fotoRimasta && "La foto non si è tolta: in «Scontrini registrati» premi «Togli la foto».";
    aggiungiAvviso(avvisoCarta);
    aggiungiAvviso(foto);
    try {
      await rileggi(entityId);
    } catch (e) {
      setErrore(`Salvato. Non riesco a rileggere i conti (${e.message}): riapri la pagina, non ripetere.`);
    }
  };

  const cancella = async (ids, rata) => {
    setErrore("");
    try {
      await archivio.cancella(ids);
    } catch (e) {
      setErrore(
        fraseMovimentoDaCollocare(e)
          ? "Questo movimento viene da uno scontrino: vai in «Scontrini» e premi «Annulla la registrazione»."
          : e.message,
      );
      return;
    }
    await dopoLaScrittura();
    if (!rata) return;
    try {
      await archivio.riapriRata(rata);
      setGiroRate((n) => n + 1);
    } catch (e) {
      setErrore(`Cancellato, ma la rata risulta ancora pagata (${e.message}).`);
    }
  };

  return (
    <div className="testo-sala max-w-xl mx-auto pb-16 space-y-4">
      <h1 className="font-serif text-2xl text-b58-charcoal">{archivio.titolo}</h1>

      <section className={scheda} aria-label="Quanto ho">
        <Voce nome="Contanti" valore={quanto.contanti} />
        <Voce nome="Libretto" valore={quanto.libretto} />
        <div className="mt-2 border-t border-b58-charcoal/10 pt-2 font-semibold">
          <Voce nome="Totale" valore={quanto.totale} />
        </div>
      </section>

      {avviso && (
        <p role="status" className="rounded-lg bg-b58-parchment px-3 py-2 text-b58-ambra-dark-testo">
          {avviso}
        </p>
      )}

      {inAttesa.length > 0 && (
        <section aria-label="Da confermare" className="space-y-3">
          <h2 className="font-semibold text-b58-charcoal">Da confermare</h2>
          <ul className="space-y-3">
            {(archivio.scontrini.tutti ? inAttesa.slice(0, SCONTRINI_IN_VISTA) : inAttesa).map((s) => (
              <RigaScontrino
                key={s.id}
                spesa={s}
                storia={storia}
                onUsata={ricorda}
                scontrini={archivio.scontrini}
                foto={s.foto_path && <FotoSpesa path={s.foto_path} indirizzo={archivio.scontrini.urlFoto} />}
                onCollocata={scontrinoRegistrato}
                onTolta={scontrinoTolto}
              />
            ))}
          </ul>
          {archivio.scontrini.tutti && inAttesa.length > SCONTRINI_IN_VISTA && (
            <Link to={archivio.scontrini.tutti} className={`w-full inline-flex items-center justify-center ${bottone(false)}`}>
              Tutti gli scontrini da registrare: {inAttesa.length}
            </Link>
          )}
        </section>
      )}

      <div className="grid gap-2">
        {GESTI.map((g) => (
          <button
            key={g.id}
            type="button"
            aria-pressed={gesto === g.id}
            onClick={() => setGesto(gesto === g.id ? null : g.id)}
            className={bottone(gesto === g.id)}
          >
            {g.etichetta}
          </button>
        ))}
      </div>

      {gesto && (
        <Modulo key={gesto} archivio={archivio} gesto={gesto} entityId={entityId} pensione={ultimaPensione(movimenti)} onFatto={dopoLaScrittura} />
      )}

      <button
        type="button"
        aria-pressed={gesto === "altro"}
        onClick={() => setGesto(gesto === "altro" ? null : "altro")}
        className="tocco-bottone testo-sala text-b58-charcoal-soft underline"
      >
        Altro movimento
      </button>

      {archivio.scontrini.fotografa && (
        <FotografaScontrino onFotografa={archivio.scontrini.fotografa} onFatto={rileggiScontrini} />
      )}

      {archivio.conMemo && (
        <>
      <div className="flex flex-wrap gap-2">
        <Link to={INDIRIZZO_MEMO} className={`flex-1 inline-flex items-center justify-center ${bottone(false)}`}>
          Dillo a MEMO
        </Link>
        <Link to="/fotografa" className={`flex-1 inline-flex items-center justify-center ${bottone(false)}`}>
          Fotografa uno scontrino
        </Link>
      </div>
      <Link to="/cassa/da-collocare" className="tocco-bottone inline-flex items-center text-b58-charcoal-soft underline">
        Scontrini registrati
      </Link>
        </>
      )}

      {entityId && <RateDiCasa key={giroRate} archivio={archivio} entityId={entityId} onPagata={dopoLaScrittura} />}

      {errore && (
        <p role="alert" className="rounded-lg bg-b58-terracotta/10 px-3 py-2 text-b58-terracotta-dark-testo">
          {errore}
        </p>
      )}

      <section className={scheda} aria-label="Questo mese">
        <h2 className="font-semibold text-b58-charcoal mb-2">Questo mese</h2>
        <Voce nome="Entrate" valore={mese.entrate} />
        <Voce nome="Uscite" valore={mese.uscite} />
        <Voce nome="Resta" valore={mese.resta} />
        {mese.categorie.length > 0 && (
          <>
            <h3 className="font-medium text-b58-charcoal-soft mt-3 mb-1">Dove vanno i soldi</h3>
            {mese.categorie.map((c) => (
              <Voce key={c.nome} nome={c.nome} valore={c.totale} />
            ))}
          </>
        )}
      </section>

      <section className={scheda} aria-label="Ultimi movimenti">
        <h2 className="font-semibold text-b58-charcoal mb-2">Ultimi movimenti</h2>
        {righe.length === 0 && <p className="text-b58-charcoal-soft">Ancora nessun movimento.</p>}
        <ul className="divide-y divide-b58-charcoal/10">
          {(tutte ? righe : righe.slice(0, RIGHE_ALL_INIZIO)).map((r) => {
            const m = r.movimento;
            const segno = r.spostamento ? "" : m.direction === "entrata" ? "+ " : "− ";
            return (
              <li key={m.id} className="py-1">
                <button
                  type="button"
                  aria-expanded={aperta === m.id}
                  onClick={() => setAperta(aperta === m.id ? null : m.id)}
                  className="tocco-bottone w-full flex items-center justify-between gap-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-b58-charcoal">{r.titolo}</span>
                    <span className="block text-b58-charcoal-soft">
                      {formatDate(m.movement_date)}
                      {!r.spostamento && ` · ${r.carta ? "carta c/c" : m.mezzo === "banca" ? "libretto" : "contanti"}`}
                      {r.nota ? ` · ${r.nota}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-b58-charcoal">
                    {segno}
                    {formatEUR(m.amount)}
                  </span>
                </button>
                {aperta === m.id && (
                  <div className="pb-2 space-y-2">
                    {!r.spostamento && (
                      <Correzione archivio={archivio} movimento={m} gemella={r.carta ? r.ids[1] : null} onFatto={dopoLaScrittura} />
                    )}
                    <ConfermaDistruttiva
                      etichetta="Cancella"
                      domanda={`Cancello ${r.titolo} di ${formatEUR(m.amount)}?`}
                      cosaSparisce="Il movimento sparisce dai conti."
                      etichettaConferma="Sì, cancella"
                      onConferma={() => cancella(r.ids, rataDi(m))}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!tutte && righe.length > RIGHE_ALL_INIZIO && (
          <button type="button" onClick={() => setTutte(true)} className={`mt-2 w-full ${bottone(false)}`}>
            Mostra tutti ({righe.length})
          </button>
        )}
      </section>
    </div>
  );
}

function Voce({ nome, valore }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-b58-charcoal">
      <span>{nome}</span>
      <span>{formatEUR(valore)}</span>
    </div>
  );
}

function Scelta({ titolo, opzioni, valore, onCambia }) {
  return (
    <div role="group" aria-label={titolo}>
      <p className={etichettaCampo}>{titolo}</p>
      <div className="flex flex-wrap gap-2">
        {opzioni.map(([v, nome]) => (
          <button key={String(v)} type="button" aria-pressed={valore === v} onClick={() => onCambia(v)} className={bottone(valore === v)}>
            {nome}
          </button>
        ))}
      </div>
    </div>
  );
}

const MEZZI = [
  ["cassa", "Contanti"],
  ["banca", "Libretto"],
];

// I campi comuni ai gesti e alla correzione.
function CampiBase({ form, cambia }) {
  return (
    <>
      <label className="block">
        <span className={etichettaCampo}>Importo €</span>
        <input type="text" inputMode="decimal" value={form.importo} onChange={(e) => cambia("importo", e.target.value)} className={campo} />
      </label>
      <label className="block">
        <span className={etichettaCampo}>Giorno</span>
        <input type="date" value={form.data} onChange={(e) => cambia("data", e.target.value)} className={`${campo} campo-data`} />
      </label>
      <label className="block">
        <span className={etichettaCampo}>Nota (se serve)</span>
        <input type="text" value={form.nota} onChange={(e) => cambia("nota", e.target.value)} className={campo} />
      </label>
    </>
  );
}

function useSalvataggio(form, onFatto, scrivi) {
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState("");
  const invia = async (e) => {
    e.preventDefault();
    if (salvando) return;
    const importo = leggiImporto(form.importo);
    if (!importo) return setErrore("Scrivi un importo, per esempio 12,50.");
    if (!form.data) return setErrore("Scegli il giorno.");
    setSalvando(true);
    setErrore("");
    try {
      await scrivi(importo);
    } catch (err) {
      setErrore(err.message);
      setSalvando(false);
      return;
    }
    await onFatto();
  };
  return { salvando, errore, invia };
}

function Modulo({ archivio, gesto, entityId, pensione, onFatto }) {
  const [form, setForm] = useState({
    importo: gesto === "pensione" ? pensione : "",
    data: oggiLocale(),
    nota: "",
    categoria: "",
    mezzo: "cassa",
    versamento: false,
    carta: false,
  });
  const cambia = (chiave, valore) => setForm((f) => ({ ...f, [chiave]: valore }));
  const { salvando, errore, invia } = useSalvataggio(form, onFatto, async (importo) => {
    const comune = { entityId, importo, data: form.data, nota: form.nota };
    if (gesto === "prelievo") return archivio.sposta({ ...comune, versoIlLibretto: false });
    if (gesto === "pensione") return archivio.registra({ ...comune, direction: "entrata", mezzo: "banca", categoria: PENSIONE });
    if (gesto === "altro" && form.versamento) return archivio.sposta({ ...comune, versoIlLibretto: true });
    if (!form.categoria) throw new Error(gesto === "uscita" ? "Scegli per cosa." : "Scegli che entrata è.");
    if (gesto === "uscita" && form.carta) return archivio.conCarta({ ...comune, categoria: form.categoria });
    return archivio.registra({
      ...comune,
      direction: gesto === "uscita" ? "uscita" : "entrata",
      // Dal libretto non si paga: si può soltanto prelevare.
      mezzo: gesto === "uscita" ? "cassa" : form.mezzo,
      categoria: form.categoria,
    });
  });

  return (
    <form onSubmit={invia} className={`${scheda} space-y-3`}>
      {gesto === "uscita" && (
        <p className="text-b58-charcoal-soft">Con la carta c/c, contanti e libretto non cambiano.</p>
      )}
      {gesto === "prelievo" && <p className="text-b58-charcoal-soft">Dal libretto ai contanti. Non conta come spesa.</p>}
      {gesto === "pensione" && <p className="text-b58-charcoal-soft">Entra sul libretto. Controlla l'importo.</p>}
      {gesto === "altro" && (
        <Scelta
          titolo="Che cosa è successo"
          valore={form.versamento}
          onCambia={(v) => cambia("versamento", v)}
          opzioni={[
            [false, "Altra entrata"],
            [true, "Versato sul libretto"],
          ]}
        />
      )}
      <CampiBase form={form} cambia={cambia} />
      {gesto === "uscita" && (
        <Scelta
          titolo="Come hai pagato"
          valore={form.carta}
          onCambia={(v) => cambia("carta", v)}
          opzioni={[
            [false, "Contanti"],
            [true, "Carta c/c"],
          ]}
        />
      )}
      {gesto === "uscita" && (
        <Scelta titolo="Per cosa" valore={form.categoria} onCambia={(v) => cambia("categoria", v)} opzioni={CATEGORIE_USCITA.map((c) => [c, c])} />
      )}
      {gesto === "altro" && !form.versamento && (
        <>
          <Scelta
            titolo="Che entrata"
            valore={form.categoria}
            onCambia={(v) => cambia("categoria", v)}
            opzioni={["Altra entrata", SALDO_INIZIALE].map((c) => [c, c])}
          />
          <Scelta titolo="Contanti o libretto" valore={form.mezzo} onCambia={(v) => cambia("mezzo", v)} opzioni={MEZZI} />
        </>
      )}
      {errore && (
        <p role="alert" className="text-b58-terracotta-dark-testo">
          {errore}
        </p>
      )}
      <button type="submit" disabled={salvando} className={`w-full disabled:opacity-50 ${bottone(true)}`}>
        {salvando ? "Salvo…" : "Salva"}
      </button>
    </form>
  );
}

function Correzione({ archivio, movimento, gemella, onFatto }) {
  const attuale = movimento.causale?.label ?? "";
  const note = movimento.direction === "uscita" ? CATEGORIE_USCITA : CATEGORIE_ENTRATA;
  const categorie = attuale && !note.includes(attuale) ? [attuale, ...note] : note;
  const [form, setForm] = useState({
    importo: String(movimento.amount).replace(".", ","),
    data: movimento.movement_date,
    nota: movimento.business_purpose ?? "",
    categoria: attuale,
    mezzo: movimento.mezzo,
  });
  const cambia = (chiave, valore) => setForm((f) => ({ ...f, [chiave]: valore }));
  const { salvando, errore, invia } = useSalvataggio(form, onFatto, (importo) =>
    archivio.correggi(movimento, { ...form, importo }, gemella),
  );

  return (
    <form onSubmit={invia} className="space-y-3">
      <CampiBase form={form} cambia={cambia} />
      <Scelta titolo="Categoria" valore={form.categoria} onCambia={(v) => cambia("categoria", v)} opzioni={categorie.map((c) => [c, c])} />
      {/* Una spesa in contanti non passa al libretto: da lì si preleva soltanto. */}
      {!gemella && !(movimento.direction === "uscita" && movimento.mezzo === "cassa") && (
        <Scelta titolo="Contanti o libretto" valore={form.mezzo} onCambia={(v) => cambia("mezzo", v)} opzioni={MEZZI} />
      )}
      {errore && (
        <p role="alert" className="text-b58-terracotta-dark-testo">
          {errore}
        </p>
      )}
      <button type="submit" disabled={salvando} className={`w-full disabled:opacity-50 ${bottone(true)}`}>
        {salvando ? "Salvo…" : "Salva la correzione"}
      </button>
    </form>
  );
}
