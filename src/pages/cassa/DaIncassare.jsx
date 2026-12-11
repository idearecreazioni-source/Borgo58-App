import { useCallback, useEffect, useRef, useState } from "react";
import { senzaInglese } from "../../lib/calcoli/erroriDiRete";
import { Link } from "react-router-dom";
import DatoNonLetto from "../../components/DatoNonLetto";
import Didascalia from "../../components/Didascalia";
import {
  avvisoIncassoInMeseChiuso,
  caparraDelConto,
  chiudiSenzaIncasso,
  contiDaIncassare,
  incassaContoDifferito,
  incassaContoDifferitoConSconto,
  nomeContoDaIncassare,
  riepilogoChiusureInSeguito,
} from "../../lib/api/orders";
import { scontoIncassoAcceso } from "../../lib/ambiente";
import { listCausali } from "../../lib/api/cash";
import { formatDate, formatEUR } from "../../lib/constants";
import { NON_LETTO, nonLetto } from "../../lib/calcoli/letture";

// I CONTI DA INCASSARE — 30/11/2026.
//
// Un conto chiuso «in seguito» (il cliente se n'è andato senza pagare) sta qui finché il titolare non lo incassa. Il
// tavolo è libero e il magazzino è già sceso: qui si vede soltanto chi deve pagare, quanto, e da quanti giorni aspetta.
//
// ⚠️ NESSUNA NOTIFICA, ed è voluto (Alessio, 29/11): è un elenco da guardare, non un campanello. «Da quanti giorni»
//    sale da solo ed è il solo segnale; il titolare decide quando incassare.
// ⚠️ «NON LO SO» NON È «NESSUNO»: se la lettura fallisce si dice, con la via per riprovare (regola del 19/08).
// ⚠️ SE IL CLIENTE HA VERSATO UNA CAPARRA SI PROPONE, NON SI SCALA DA SOLA (decisione del 26/08): finché il titolare non
//    sceglie, i pulsanti di pagamento restano spenti. Stessa regola della chiusura in sala.

const giorniFrase = (g) => (g <= 0 ? "oggi" : g === 1 ? "da 1 giorno" : `da ${g} giorni`);

function Incassa({ conto, onFatto, onErrore, onChiudi }) {
  // `null` = ancora in lettura; `NON_LETTO` = la lettura non è riuscita; altrimenti la proposta (o `{}` se non c'e').
  const [caparra, setCaparra] = useState(null);
  const [scelta, setScelta] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  // Una frase che dice se il mese del consumo e' gia' chiuso. NON blocca niente.
  const [avviso, setAvviso] = useState(null);

  const leggiCaparra = useCallback(() => {
    setCaparra(null);
    caparraDelConto(conto.order_id)
      .then((c) => setCaparra(c ?? {}))
      .catch(() => setCaparra(NON_LETTO));
  }, [conto.order_id]);

  useEffect(() => {
    leggiCaparra();
  }, [leggiCaparra]);

  useEffect(() => {
    // SILENZIO MOTIVATO: l'avviso e' un di piu' che non blocca l'incasso; se non si legge non si scrive, e l'incasso e i numeri
    // restano quelli di sempre (i soldi entrano comunque nel giorno dell'incasso).
    avvisoIncassoInMeseChiuso(conto.order_id).then(setAvviso).catch(() => setAvviso(null));
  }, [conto.order_id]);

  const siPuoScalare = Boolean(caparra && caparra.si_puo_scalare);
  const aspetta = caparra === null || nonLetto(caparra) || (siPuoScalare && scelta === null);

  // SCONTO E OMAGGIO ALL'INCASSO (1/12/2026): stessa regola della Sala (registro sconti e omaggi, causale OBBLIGATORIA, il
  // database confronta il totale che hai davanti col suo). `modo` = null | "sconto" | "omaggio".
  // ⚠️ Un conto che ha la fattura (da emettere o già emessa) non si sconta e non si omaggia: i pulsanti non ci sono.
  const [modo, setModo] = useState(null);
  const [causali, setCausali] = useState(null); // null = non ancora letta, NON_LETTO = lettura fallita
  const [causaleId, setCausaleId] = useState("");
  const [incassato, setIncassato] = useState("");
  // La divisione contanti + carta dello sconto: si scrive solo la parte in contanti, la carta è il resto.
  const [diviso, setDiviso] = useState(false);
  const [inContanti, setInContanti] = useState("");
  const conFattura = Boolean(conto.documento_fiscale);
  const scontoAcceso = scontoIncassoAcceso();
  const totale = Number(conto.importo);

  const apriModo = (m) => {
    setModo(m);
    setErrore("");
    if (causali === null || nonLetto(causali)) {
      setCausali(null);
      listCausali("sconto_omaggio")
        .then((c) => setCausali(c ?? []))
        .catch(() => setCausali(NON_LETTO));
    }
  };

  // Ai centesimi, come fa il database: 42,499 è 42,50 anche per lui.
  const importoSconto = Math.round(Number(String(incassato).replace(",", ".")) * 100) / 100;
  const scontoValido = Number.isFinite(importoSconto) && importoSconto > 0 && importoSconto < totale;
  const pronto = !aspetta && Boolean(causaleId) && Array.isArray(causali);

  // ⚠️ Con la caparra scalata il prezzo finale la COMPRENDE: quello che si prende (o si rende) adesso è la differenza.
  const caparraScalata = siPuoScalare && scelta === true ? Number(caparra.importo) : 0;
  const adesso = Math.round((importoSconto - caparraScalata) * 100) / 100;

  // ⚠️ Le quote si dividono su quello che si prende ADESSO (senza la caparra scalata), ed entrambe sopra zero.
  const siPuoDividere = scontoValido && adesso > 0;
  const quotaContanti = Math.round(Number(String(inContanti).replace(",", ".")) * 100) / 100;
  const quotaCarta = Math.round((adesso - quotaContanti) * 100) / 100;
  const divisioneValida = siPuoDividere && Number.isFinite(quotaContanti) && quotaContanti > 0 && quotaCarta > 0;

  const chiudiModo = () => {
    setModo(null);
    setCausaleId("");
    setIncassato("");
    setDiviso(false);
    setInContanti("");
    setErrore("");
  };

  const confermaSconto = async (come) => {
    setBusy(true);
    setErrore("");
    try {
      await incassaContoDifferitoConSconto(conto.order_id, {
        isGift: false,
        fullAmount: totale,
        collectedAmount: importoSconto,
        causaleId,
        ...come,
        scalaCaparra: siPuoScalare && scelta === true,
      });
      onFatto();
    } catch (e) {
      setErrore(e.message);
      setBusy(false);
      onErrore();
    }
  };

  const confermaOmaggio = async () => {
    setBusy(true);
    setErrore("");
    try {
      await incassaContoDifferitoConSconto(conto.order_id, {
        isGift: true,
        fullAmount: totale,
        causaleId,
        // ⚠️ Sull'omaggio la caparra torna INTERA al cliente in contanti (decisione di Alessio, 27/08).
        scalaCaparra: siPuoScalare && scelta === true,
      });
      onFatto();
    } catch (e) {
      setErrore(e.message);
      setBusy(false);
      onErrore();
    }
  };

  const paga = async (mezzo) => {
    setBusy(true);
    setErrore("");
    try {
      await incassaContoDifferito(conto.order_id, { mezzo, scalaCaparra: siPuoScalare && scelta === true });
      onFatto();
    } catch (e) {
      setErrore(e.message);
      setBusy(false);
      // ⚠️ Un errore ambiguo (la risposta non arriva ma il database ha scritto) non deve far reincassare: si rilegge l'elenco.
      onErrore();
    }
  };

  const etichetta = `${conto.tavolo}, ${formatEUR(conto.importo)}`;

  return (
    <div className="mt-3 space-y-2 rounded-lg bg-b58-cream-dark/60 p-3" data-incassa={conto.order_id}>
      {nonLetto(caparra) && (
        <div className="testo-sala bg-b58-terracotta/15 ring-2 ring-b58-terracotta-dark/40 rounded-lg px-3 py-2">
          <p className="text-b58-charcoal font-medium testo-sala-grande">
            Non sono riuscito a controllare se questo cliente ha versato una caparra.
          </p>
          <p className="text-b58-charcoal-soft mt-0.5">
            Non vuol dire che non ce ne sia una. Riprova prima di incassare: potrebbe pagare due volte.
          </p>
          <button
            type="button"
            onClick={leggiCaparra}
            className="tocco-bottone mt-2 rounded-lg bg-b58-azione hover:bg-b58-azione-dark transition-colors text-b58-sul-colore testo-sala font-medium px-4"
          >
            Riprova
          </button>
        </div>
      )}
      {caparra && (caparra.frase || siPuoScalare) && (
        <div className="testo-sala space-y-2">
          <p className="text-b58-charcoal testo-sala-grande">
            {modo || !caparra.frase ? "Questo cliente ha versato una caparra." : caparra.frase}
          </p>
          {siPuoScalare && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setScelta(true)}
                aria-pressed={scelta === true}
                className={`tocco-bottone rounded-lg border px-3 testo-sala font-medium ${scelta === true ? "bg-b58-azione text-b58-sul-colore border-transparent" : "border-b58-charcoal/15 text-b58-charcoal"}`}
              >
                Scala la caparra
              </button>
              <button
                type="button"
                onClick={() => setScelta(false)}
                aria-pressed={scelta === false}
                className={`tocco-bottone rounded-lg border px-3 testo-sala font-medium ${scelta === false ? "bg-b58-azione text-b58-sul-colore border-transparent" : "border-b58-charcoal/15 text-b58-charcoal"}`}
              >
                Non scalarla
              </button>
            </div>
          )}
        </div>
      )}
      {avviso && (
        <p role="note" className="testo-sala text-b58-charcoal bg-b58-cream-dark rounded-lg px-3 py-2" data-avviso-mese-chiuso>
          {avviso}
        </p>
      )}
      {errore && <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">{errore}</p>}
      {modo === "omaggio" && siPuoScalare && (
        <p className="testo-sala text-b58-charcoal-soft">Con l'omaggio la caparra, se la scali, torna intera al cliente in contanti.</p>
      )}
      {modo && (
        <div className="space-y-2" data-sconto-omaggio={modo}>
          <h3 className="testo-sala font-medium text-b58-charcoal">
            {modo === "sconto" ? "Sconto" : "Omaggio"} — {formatEUR(totale)} a listino
          </h3>
          {modo === "sconto" && (
            <>
            <p className="testo-sala text-b58-charcoal" role="note">
              Lo scontrino di un conto scontato non esce da qui: per ora si fa a mano sul registratore.
            </p>
            <label className="block testo-sala text-b58-charcoal">
              Prezzo finale dopo lo sconto{caparraScalata > 0 ? " (caparra compresa)" : ""}
            <input
              type="number"
              autoFocus
              step="0.01"
              min="0"
              max={totale}
              value={incassato}
              onChange={(e) => setIncassato(e.target.value)}
              aria-label="Prezzo finale dopo lo sconto"
              placeholder="€"
              className="mt-1 w-full rounded-lg border border-b58-charcoal/20 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal"
            />
            </label>
            {incassato !== "" && !scontoValido && (
              <p className="testo-sala text-b58-terracotta-dark-testo">
                Scrivi un prezzo più di zero e meno di {formatEUR(totale)}.
              </p>
            )}
            {scontoValido && caparraScalata > 0 && (
              <p className="testo-sala testo-sala-grande text-b58-charcoal" data-adesso>
                {adesso >= 0 ? `Da incassare adesso: ${formatEUR(adesso)}` : `Da restituire in contanti: ${formatEUR(-adesso)}`}
              </p>
            )}
            </>
          )}
          {modo === "omaggio" && (
            <p className="testo-sala text-b58-charcoal" role="note">
              Per l'omaggio non esce nessuno scontrino.
              {caparraScalata > 0 ? ` Restituisci ${formatEUR(caparraScalata)} di caparra in contanti.` : ""}
            </p>
          )}
          {nonLetto(causali) ? (
            <p role="alert" className="testo-sala text-b58-terracotta-dark-testo">
              Non riesco a leggere i motivi di sconto e omaggio. Chiudi e riprova: senza il motivo non si può confermare.
            </p>
          ) : (
            <select
              autoFocus={modo === "omaggio"}
              value={causaleId}
              onChange={(e) => setCausaleId(e.target.value)}
              aria-label="Perché? — obbligatorio"
              className="w-full rounded-lg border border-b58-charcoal/20 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal"
            >
              <option value="">Perché? — obbligatorio</option>
              {(causali ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
          {modo === "sconto" && diviso && (
            <div className="space-y-1">
              <label className="block testo-sala text-b58-charcoal">
                Quanto in contanti
                <input
                  type="number"
                  autoFocus
                  step="0.01"
                  min="0"
                  value={inContanti}
                  onChange={(e) => setInContanti(e.target.value)}
                  aria-label="Quanto in contanti"
                  placeholder="€"
                  className="mt-1 w-full rounded-lg border border-b58-charcoal/20 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal"
                />
              </label>
              <div role="status">
                {divisioneValida ? (
                  <p className="testo-sala testo-sala-grande text-b58-charcoal" data-con-la-carta>
                    Con la carta: {formatEUR(quotaCarta)}
                  </p>
                ) : (
                  <p className="testo-sala text-b58-charcoal-soft">
                    {siPuoDividere
                      ? `Scrivi una parte in contanti più di zero e meno di ${formatEUR(adesso)}.`
                      : scontoValido
                        ? "Adesso non c'è niente da incassare, quindi niente da dividere: premi «Non dividere»."
                        : "Prima scrivi il prezzo finale: si divide solo quello che si prende adesso."}
                  </p>
                )}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {modo === "sconto" && diviso ? (
              <button
                type="button"
                disabled={busy || !pronto || !divisioneValida}
                onClick={() =>
                  confermaSconto({
                    pagamenti: [
                      { mezzo: "contante", importo: quotaContanti },
                      { mezzo: "carta", importo: quotaCarta },
                    ],
                  })
                }
                aria-label={`Conferma la divisione dello sconto, ${etichetta}`}
                className="tocco-bottone rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-40 transition-colors text-b58-sul-colore testo-sala font-medium px-4"
              >
                Conferma: parte in contanti, parte con la carta
              </button>
            ) : modo === "sconto" ? (
              <>
                <button
                  type="button"
                  disabled={busy || !pronto || !scontoValido}
                  onClick={() => confermaSconto({ mezzo: "contante" })}
                  aria-label={`Sconto, incassato in contanti, ${etichetta}`}
                  className="tocco-bottone rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-40 transition-colors text-b58-sul-colore testo-sala font-medium px-4"
                >
                  Conferma: incassato in contanti
                </button>
                <button
                  type="button"
                  disabled={busy || !pronto || !scontoValido}
                  onClick={() => confermaSconto({ mezzo: "carta" })}
                  aria-label={`Sconto, incassato con la carta, ${etichetta}`}
                  className="tocco-bottone rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-40 transition-colors text-b58-sul-colore testo-sala font-medium px-4"
                >
                  Conferma: incassato con la carta
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || !pronto}
                onClick={confermaOmaggio}
                aria-label={`Conferma l'omaggio, ${etichetta}`}
                className="tocco-bottone rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-40 transition-colors text-b58-sul-colore testo-sala font-medium px-4"
              >
                Conferma l'omaggio
              </button>
            )}
            {modo === "sconto" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDiviso((d) => !d);
                  setInContanti("");
                }}
                className="tocco-bottone rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark disabled:opacity-40 transition-colors text-b58-charcoal testo-sala font-medium px-4"
              >
                {diviso ? "Non dividere" : "Dividi contanti e carta"}
              </button>
            )}
            <button type="button" disabled={busy} onClick={chiudiModo} className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-terracotta-dark-testo px-2">
              Indietro
            </button>
          </div>
        </div>
      )}
      {!modo && (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || aspetta}
          onClick={() => paga("contante")}
          aria-label={`Incassato in contanti, ${etichetta}`}
          autoFocus
          className="tocco-bottone rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-40 transition-colors text-b58-sul-colore testo-sala font-medium px-4"
        >
          Incassato in contanti
        </button>
        <button
          type="button"
          disabled={busy || aspetta}
          onClick={() => paga("carta")}
          aria-label={`Incassato con la carta, ${etichetta}`}
          className="tocco-bottone rounded-lg bg-b58-azione hover:bg-b58-azione-dark disabled:opacity-40 transition-colors text-b58-sul-colore testo-sala font-medium px-4"
        >
          Incassato con la carta
        </button>
        {scontoAcceso && !conFattura && (
          <>
            <button
              type="button"
              disabled={busy || aspetta}
              onClick={() => apriModo("sconto")}
              aria-label={`Sconto, ${etichetta}`}
              className="tocco-bottone rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark disabled:opacity-40 transition-colors text-b58-charcoal testo-sala font-medium px-4"
            >
              Sconto
            </button>
            <button
              type="button"
              disabled={busy || aspetta}
              onClick={() => apriModo("omaggio")}
              aria-label={`Omaggio, ${etichetta}`}
              className="tocco-bottone rounded-lg border border-b58-charcoal/15 hover:bg-b58-cream-dark disabled:opacity-40 transition-colors text-b58-charcoal testo-sala font-medium px-4"
            >
              Omaggio
            </button>
          </>
        )}
        <button type="button" onClick={onChiudi} aria-label={`Indietro, ${etichetta}`} className="tocco-bottone testo-sala text-b58-charcoal-soft hover:text-b58-terracotta-dark-testo px-2">
          Indietro
        </button>
      </div>
      )}
      {scontoAcceso && !modo && conFattura && (
        <p className="testo-sala text-b58-charcoal-soft">Questo conto ha la fattura: si incassa com'è, senza sconto né omaggio.</p>
      )}
    </div>
  );
}

function ContoDaIncassare({ conto, onIncassato, onErrore }) {
  const [nome, setNome] = useState(conto.nome ?? "");
  const [salvato, setSalvato] = useState(false);
  const [errore, setErrore] = useState("");
  const [incassando, setIncassando] = useState(false);
  const [motivo, setMotivo] = useState(null); // null = non si sta chiudendo senza incasso
  const [chiudendo, setChiudendo] = useState(false);

  const senzaIncasso = async () => {
    setErrore("");
    setChiudendo(true);
    try {
      await chiudiSenzaIncasso(conto.order_id, motivo.trim());
      onIncassato(conto.order_id);
    } catch (e) {
      setErrore(senzaInglese(e, "chiudere il conto"));
      setChiudendo(false);
    }
  };

  const salvaNome = async () => {
    if ((nome ?? "").trim() === (conto.nome ?? "")) return;
    setErrore("");
    try {
      await nomeContoDaIncassare(conto.order_id, nome);
      // ⚠️ NON si rilegge l'elenco: smonterebbe la lista, il pannello «Incassa» aperto e i nomi ancora da salvare.
      setSalvato(true);
    } catch (e) {
      setErrore(e.message);
    }
  };

  const piatti = (conto.piatti ?? []).map((p) => `${p.quantita}× ${p.nome}`).join(", ");

  return (
    <li className="rounded-lg border border-b58-charcoal/15 px-3 py-2" data-conto-da-incassare={conto.order_id}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="testo-sala-grande text-b58-charcoal font-medium">
          {conto.tavolo} · {conto.serata ? formatDate(conto.serata) : "serata non indicata"}
        </span>
        <span className="testo-sala-grande font-medium text-b58-charcoal">{formatEUR(conto.importo)}</span>
      </div>
      <p className="testo-sala text-b58-charcoal-soft">
        Aspetta {giorniFrase(conto.giorni)}
        {conto.chiuso_da_email ? ` · chiuso da ${conto.chiuso_da_email}` : ""}
        {conto.documento_fiscale === "fattura_da_emettere" ? " · il cliente vuole la fattura" : ""}
        {conto.documento_fiscale === "fattura" ? " · fattura già emessa" : ""}
      </p>
      {piatti && <p className="testo-sala text-b58-charcoal-soft">{piatti}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            setSalvato(false);
          }}
          onBlur={salvaNome}
          maxLength={200}
          aria-label={`Chi deve pagare il conto ${conto.tavolo}`}
          placeholder="Chi deve pagare (facoltativo)"
          className="flex-1 min-w-[12rem] rounded-lg border border-b58-charcoal/20 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal"
        />
        {salvato && (
          <span role="status" className="testo-sala text-b58-charcoal-soft">
            Nome salvato
          </span>
        )}
        {!incassando && (
          <button
            type="button"
            aria-label={`Incassa il conto ${conto.tavolo}`}
            onClick={() => setIncassando(true)}
            className="tocco-bottone rounded-lg bg-b58-olive hover:bg-b58-olive-dark transition-colors text-b58-sul-colore testo-sala-grande font-semibold px-5"
          >
            Incassa
          </button>
        )}
      </div>
      {errore && (
        <p role="alert" className="testo-sala text-b58-terracotta-dark-testo mt-1">
          {errore}
        </p>
      )}
      {!incassando && motivo === null && (
        <button
          type="button"
          aria-label={`Chiudi senza incasso il conto ${conto.tavolo}`}
          onClick={() => setMotivo("")}
          className="tocco-bottone mt-1 testo-sala text-b58-charcoal-soft underline"
        >
          Non lo incasserò
        </button>
      )}
      {motivo !== null && (
        <div className="mt-2 rounded-lg bg-b58-campo px-3 py-2">
          <p className="testo-sala text-b58-charcoal">
            Il conto si chiude senza incasso e non si riapre: niente ricavo, e coperti e food cost non lo contano. Il
            magazzino resta sceso.
          </p>
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={500}
            aria-label={`Perché non si incassa il conto ${conto.tavolo}`}
            placeholder="Motivo (obbligatorio)"
            className="my-2 w-full rounded-lg border border-b58-charcoal/20 bg-b58-campo px-3 py-2 testo-sala text-b58-charcoal"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={chiudendo || motivo.trim().length < 3}
              onClick={senzaIncasso}
              className="tocco-bottone rounded-lg bg-b58-azione text-b58-sul-colore testo-sala px-4 disabled:opacity-60"
            >
              Chiudi senza incasso
            </button>
            <button type="button" onClick={() => setMotivo(null)} className="tocco-bottone testo-sala text-b58-charcoal-soft px-3">
              Lascia da incassare
            </button>
          </div>
        </div>
      )}
      {incassando && (
        <Incassa conto={conto} onFatto={() => onIncassato(conto.order_id)} onErrore={onErrore} onChiudi={() => setIncassando(false)} />
      )}
    </li>
  );
}

export default function DaIncassare() {
  const [conti, setConti] = useState(null);
  const [riepilogo, setRiepilogo] = useState(null);
  const [errore, setErrore] = useState("");

  // ⚠️ Una risposta vecchia non deve rimettere in elenco un conto appena incassato: conta solo l'ultima richiesta.
  const sequenza = useRef(0);

  const leggi = useCallback((silenziosa = false) => {
    const mia = ++sequenza.current;
    if (!silenziosa) {
      setErrore("");
      setConti(null);
    }
    contiDaIncassare()
      .then((l) => {
        if (mia === sequenza.current) setConti(l);
      })
      .catch((e) => {
        if (mia === sequenza.current && !silenziosa) setErrore(e.message);
      });
    // SILENZIO MOTIVATO: il riepilogo per persona e' un di piu' sotto l'elenco; se non si legge non si scrive, e l'elenco
    // dei conti (che e' la pagina) dichiara da solo se non si e' letto.
    riepilogoChiusureInSeguito()
      .then((r) => {
        if (mia === sequenza.current) setRiepilogo(r);
      })
      .catch(() => setRiepilogo(null));
  }, []);

  useEffect(() => {
    leggi();
  }, [leggi]);

  // Dopo un incasso la riga esce subito dall'elenco e si rilegge in silenzio.
  const incassato = (orderId) => {
    setConti((l) => (l ?? []).filter((c) => c.order_id !== orderId));
    leggi(true);
  };

  const totale = (conti ?? []).reduce((s, c) => s + Number(c.importo || 0), 0);

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <Link
        to="/cassa"
        className="tocco-bottone inline-flex items-center testo-sala-grande text-b58-charcoal-soft hover:text-b58-terracotta-testo"
      >
        ← Cassa
      </Link>
      <h1 className="font-display text-2xl text-b58-charcoal mt-1 mb-6">
        Da incassare
        <Didascalia>
          I conti chiusi «in seguito»: il cliente ha consumato e deve ancora pagare. Il tavolo è libero e il magazzino è già
          sceso; qui si incassano.
        </Didascalia>
      </h1>

      {errore ? (
        <DatoNonLetto
          cosa="i conti da incassare"
          nonVuolDire="Non vuol dire che non ce ne sono: vuol dire che non lo so."
          onRiprova={() => leggi()}
        />
      ) : conti === null ? (
        <p className="testo-sala-grande text-b58-charcoal-soft">Caricamento…</p>
      ) : conti.length === 0 ? (
        <p className="testo-sala-grande text-b58-charcoal-soft">Nessun conto da incassare.</p>
      ) : (
        <>
          <p className="testo-sala-grande text-b58-charcoal mb-3">
            {conti.length === 1 ? "1 conto" : `${conti.length} conti`} · {formatEUR(totale)}
          </p>
          <ul className="space-y-2">
            {conti.map((c) => (
              <ContoDaIncassare key={c.order_id} conto={c} onIncassato={incassato} onErrore={() => leggi(true)} />
            ))}
          </ul>
        </>
      )}

      {riepilogo && riepilogo.length > 0 && (
        <section className="mt-8" data-riepilogo-in-seguito>
          <h2 className="font-display text-xl text-b58-charcoal mb-2">Chi li ha chiusi</h2>
          <ul className="space-y-1">
            {riepilogo.map((r) => (
              <li key={r.chi ?? "nessuno"} className="testo-sala text-b58-charcoal">
                {r.email ?? "Persona non indicata"}: {r.chiusi === 1 ? "1 conto chiuso" : `${r.chiusi} conti chiusi`},{" "}
                {r.incassati} incassati, {r.ancora_da_incassare} ancora da incassare ({formatEUR(r.importo_ancora_da_incassare)}
                {r.ancora_da_incassare > 0 ? `, il più vecchio ${giorniFrase(r.attesa_massima_giorni)}` : ""})
                {r.chiusi - r.incassati - r.ancora_da_incassare > 0
                  ? `, ${r.chiusi - r.incassati - r.ancora_da_incassare} chiusi senza incasso o annullati`
                  : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
