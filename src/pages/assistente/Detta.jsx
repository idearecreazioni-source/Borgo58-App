import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Didascalia from "../../components/Didascalia";
import { leggi, nonLetto } from "../../lib/calcoli/letture";
import {
  appuntiDaApprovare,
  azioniDellaDettatura,
  chiaviVoce,
  creaChiaveVoce,
  mandaDettato,
  revocaChiaveVoce,
} from "../../lib/api/voce";
import { useGestiAppunti } from "../../lib/useGestiAppunti";
import { ritornoDaMemo } from "../../lib/calcoli/ritornoMemo";
import { MODULES } from "../../data/modules";
import { spesaAiDelMese } from "../../lib/api/assistenteFoto";
import { rispondiA } from "../../lib/api/domandeMemo";
import {
  accendiSuoni,
  preparaSuoni,
  suoniAccesi,
  suonoMicrofonoAperto,
  suonoMicrofonoChiuso,
} from "../../lib/suoni";
import { titoloDellaDomanda } from "../../lib/calcoli/domande";
import {
  comeEAndata,
  componiDettato,
  creaRiconoscitore,
  fraseDaDire,
  fraseDelMicrofono,
  riconoscitoreDisponibile,
  statoDettatura,
  titoloDelRiscontro,
} from "../../lib/calcoli/voce";
import { formatEUR } from "../../lib/constants";
import BarraDelPollice from "../../components/BarraDelPollice";
import AppuntoDaApprovare from "../../components/AppuntoDaApprovare";
import RispostaMemo from "../../components/RispostaMemo";
import { ambienteCorrente } from "../../lib/ambiente";
import { segnaRegistrazione } from "../../lib/registrazioneInCorso";
import { useChatMemo } from "../../context/ChatMemoContext";
import BannerPromemoria from "../../components/BannerPromemoria";
import {
  impostaRispostaParlata,
  parla,
  rispostaParlataAccesa,
  sbloccaVoce,
  vocePresente,
} from "../../lib/voceParlata";

// =====================================================================
// PARLA E BASTA — i comandi vocali
// =====================================================================
// 🔴 SI PREME PER ACCENDERE, SI RIPREME PER SPEGNERE. Mai tenere premuto:
//    è una decisione di Alessio del 24/08, e la ragione è che in cella si
//    hanno le mani occupate — tenere premuto vuol dire una mano in meno
//    per tutto il tempo in cui si parla.
//
// 🔴 SI DETTA UNA FILZA IN UNA VOLTA SOLA. «Pomodori due casse, olio tre
//    bottiglie, tonno cinque scatole» è UNA registrazione e TRE azioni.
//
// 🔴 IL RISCONTRO ARRIVA ALLA FINE, MAI DOPO OGNI FRASE. In cella non
//    sente, e con le mani occupate non guarda: dirgli qualcosa a metà
//    serve solo a fargli perdere il filo.
//
// ⚠️ L'AUDIO NON ESCE DA QUESTO DISPOSITIVO. Il riconoscimento vocale gira
//    nel browser; quello che parte verso il gestionale è già testo. Non
//    c'è nessuna registrazione da conservare né da cancellare.

export default function Detta() {
  const { apriChat } = useChatMemo();
  const [ascolto, setAscolto] = useState(false);
  const [frasi, setFrasi] = useState([]);
  const [parziale, setParziale] = useState("");
  const [stato, setStato] = useState("");
  // 25/10/2026: la domanda che MEMO fa quando non può proporre niente.
  const [chiede, setChiede] = useState(null);
  const [errore, setErrore] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [riscontro, setRiscontro] = useState(null);
  // 🔴 LA RISPOSTA A UNA DOMANDA — MEMO consultivo, fase 1. Vive accanto
  //    al riscontro e mai insieme a lui: una frase è una domanda oppure
  //    una cosa da segnare, e mostrarli tutt'e due farebbe cercare un
  //    appunto che non c'è.
  const [risposta, setRisposta] = useState(null);
  const [attesa, setAttesa] = useState(null);
  const [spesa, setSpesa] = useState(null);
  const [chiavi, setChiavi] = useState(null);
  const [chiaveNuova, setChiaveNuova] = useState(null);
  const [nomeChiave, setNomeChiave] = useState("iPhone di Alessio");
  const [apriChiavi, setApriChiavi] = useState(false);
  const [apriGuida, setApriGuida] = useState(false);
  // La preferenza dei suoni vive nel browser di chi detta: si legge una
  // volta all'apertura, cosi la casella parte dallo stato vero.
  const [conSuoni, setConSuoni] = useState(() => suoniAccesi());

  const recRef = useRef(null);
  const frasiRef = useRef([]);
  // Il suono di apertura e gia suonato per questa accensione? Il
  // riconoscimento si riapre da se dopo una pausa, e senza questa memoria
  // il bip tornerebbe in mezzo alla dettatura.
  const suonatoRef = useRef(false);
  // Dove si trovano le schede appena nate, per portarci l'occhio.
  const nuoviRef = useRef(null);
  const disponibile = riconoscitoreDisponibile();
  // ⚠️ PERCHE' manca, non solo SE manca: la fascia di prima accusava il
  //    browser anche quando il browser era giusto e a mancare era il modo in
  //    cui la pagina girava. Vedi statoDettatura() in calcoli/voce.js.
  const perche = statoDettatura();

  // 🔴 DA DOVE SI È ARRIVATI — 11/09/2026, mandato «MEMO affidabile».
  //    Il pulsante MEMO in testata (e la voce del menu) portano qui
  //    l'indirizzo della schermata di partenza; da qui si torna lì con un
  //    tocco, che si sia finito o che si sia cambiato idea.
  //    ⚠️ Arrivando da un indirizzo scritto a mano o dalla Scorciatoia non
  //    c'è nessuna partenza, e allora non compare niente: un «torna» che
  //    non sa dove andare è un pulsante che mente.
  const location = useLocation();
  const ritorno = ritornoDaMemo(location.state?.da, MODULES);
  // «Sistema con MEMO» (25/12/2026): il testo di un promemoria, da correggere
  // o completare e poi da far leggere. Si manda solo col tocco.
  const promemoria = location.state?.promemoria ?? null;
  const [testoPromemoria, setTestoPromemoria] = useState(promemoria?.testo ?? "");
  // Lo stesso testo non si rimanda: MEMO certe cose le scrive da sé, e due
  // invii sarebbero due spese. Si ricorda anche uscendo e rientrando.
  const chiaveMandato = promemoria ? `memo-mandato:${promemoria.id}` : null;
  const [mandato, setMandato] = useState(() => (chiaveMandato ? sessionStorage.getItem(chiaveMandato) : null));
  const giaMandato = mandato !== null && mandato === testoPromemoria.trim();

  // 🔴 UNA LETTURA IN RITARDO NON RIPORTA INDIETRO LA SCHERMATA —
  //    09/09/2026. `ricarica()` parte all'apertura e di nuovo appena
  //    finisce una dettatura: sono due letture in volo sulla stessa
  //    lista. Se la prima — partita prima, quindi SENZA l'appunto appena
  //    nato — arriva per ultima, l'appunto **sparisce dallo schermo** un
  //    istante dopo essere comparso.
  //    ⚠️ E sparirebbe in silenzio: nessun errore, solo una scheda che
  //    c'era e non c'e' piu'. Il numero del giro dice chi ha l'ultima
  //    parola — vince sempre la lettura piu' recente, non la piu'
  //    veloce.
  const giroRef = useRef(0);
  const ricarica = useCallback(() => {
    const mio = giroRef.current + 1;
    giroRef.current = mio;
    leggi(appuntiDaApprovare()).then((v) => {
      if (giroRef.current === mio) setAttesa(v);
    });
    leggi(spesaAiDelMese()).then((v) => {
      if (giroRef.current === mio) setSpesa(v);
    });
  }, []);

  useEffect(() => {
    ricarica();
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* già ferma */
      }
      recRef.current = null;
    };
  }, [ricarica]);

  // -------------------------------------------------------------------
  // Il microfono
  // -------------------------------------------------------------------
  const spegni = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    try {
      rec?.stop();
    } catch {
      /* già ferma */
    }
    setAscolto(false);
    setParziale("");
  }, []);

  // 🔴 A MICROFONO ACCESO IL MENU CHIEDE PRIMA DI CAMBIARE PAGINA
  //    (12/09/2026, mandato notturno, blocco C). Qui si dice al telaio che
  //    si sta registrando, e come lasciar perdere: spegnere SENZA mandare.
  //    Cambiare pagina chiude MEMO, e quello che si è detto sparirebbe in
  //    silenzio; così lo sceglie chi tocca. Vedi `registrazioneInCorso.js`.
  useEffect(() => {
    if (!ascolto) return undefined;
    return segnaRegistrazione(() => {
      frasiRef.current = [];
      spegni();
    });
  }, [ascolto, spegni]);

  // V2 (11/10/2026): dopo una giacenza dettata MEMO lo dice anche a voce.
  const [parlata, setParlata] = useState(rispostaParlataAccesa);
  const parlataRef = useRef(parlata);
  parlataRef.current = parlata;

  const manda = useCallback(
    async (testo) => {
      if (!testo) {
        setStato("Non ho sentito niente.");
        return;
      }
      setInCorso(true);
      setErrore("");
      setStato("Sto capendo quello che hai detto…");
      try {
        const esito = await mandaDettato(testo);
        setChiede(null);

        // 🔴 MEMO NON HA CAPITO ABBASTANZA E CHIEDE (25/10/2026). Non è
        //    nato nessun appunto: la risposta si dà premendo di nuovo il
        //    microfono, e alla frase dopo MEMO si ricorda di aver chiesto.
        //    ⚠️ Il microfono NON si riapre da solo: su iPhone si apre solo
        //    da un tocco, e un ascolto partito da sé sentirebbe la cucina.
        if (esito?.esito === "chiarimento") {
          if (parlataRef.current) parla(esito.messaggio);
          setChiede({ domanda: esito.messaggio, testo });
          setRiscontro(null);
          setRisposta(null);
          setFrasi([]);
          frasiRef.current = [];
          setStato("");
          ricarica();
          return false;
        }

        // 🔴 ERA UNA DOMANDA: non è nato nessun appunto, e non c'è niente da
        //    approvare. Si legge il gestionale COL PROPRIO ACCESSO e si
        //    compone la risposta scritta.
        //    ⚠️ Le letture stanno QUI e non nella funzione online: quella
        //    gira con la chiave di servizio, dove la RLS non c'è, e la
        //    risposta sarebbe quella del database invece che quella di chi
        //    sta guardando.
        if (esito?.esito === "domanda") {
          setStato("Sto leggendo il gestionale…");
          // ⚠️ LA FRASE DETTA VIAGGIA CON LA DOMANDA, e serve davvero: su
          //    «quando scade …» e' la frase — non il modello — a dire se si
          //    parla dell'Agenda o di una cosa in cella.
          const domanda = { ...esito.domanda, testo: esito?.testo ?? testo };
          const { risposta: r } = await rispondiA(domanda);
          setRisposta({ domanda, titolo: titoloDellaDomanda(domanda), testo, r });
          setRiscontro(null);
          setFrasi([]);
          frasiRef.current = [];
          setStato("");
          // ⚠️ Anche una domanda e' costata: la riga della spesa del mese si
          //    rinfresca lo stesso, altrimenti resterebbe ferma su un numero
          //    piu' basso del vero fino alla prossima apertura.
          ricarica();
          return;
        }

        // ⚠️ Anche quando l'assistente non ha risposto, la dettatura è
        //    stata registrata col suo testo: si legge lo stesso, e quello
        //    che ha detto non si perde.
        const id = esito?.dettatura_id ?? esito?.dettatura?.dettatura_id;
        const azioni = id ? await azioniDellaDettatura(id) : [];
        // ⚠️ IL NUMERO DELLA DETTATURA SI SEGNA (11/09/2026). Fino a oggi
        //    il riscontro non lo teneva, e la rilettura dopo un «Approva» o
        //    una scelta partiva col numero vuoto: il database rispondeva che
        //    la funzione senza numero non esiste. Dopo un «Approva» lo
        //    nascondeva il silenzio; dopo una scelta RIUSCITA la schermata
        //    diceva «Non è stato scritto niente — riprova».
        // ⚠️ Prima di disegnare, così la voce parte insieme allo schermo.
        if (parlataRef.current) parla(fraseDaDire(azioni));
        setRiscontro({
          ...comeEAndata(azioni),
          testo,
          messaggio: esito?.messaggio ?? null,
          dettaturaId: id ?? null,
        });
        setRisposta(null);
        setFrasi([]);
        frasiRef.current = [];
        setStato("");
        ricarica();
      } catch (e) {
        setErrore(e.message);
        setStato("");
        return false;
      } finally {
        setInCorso(false);
      }
    },
    [ricarica],
  );

  const mandaPromemoria = async () => {
    // L'audio si prepara dentro il tocco, come per il microfono.
    preparaSuoni();
    if (parlataRef.current) sbloccaVoce();
    const testo = testoPromemoria.trim();
    if ((await manda(testo)) === false) return;
    setMandato(testo);
    sessionStorage.setItem(chiaveMandato, testo);
  };

  const accendi = () => {
    setErrore("");
    setRiscontro(null);
    setRisposta(null);
    if (!disponibile) {
      setErrore(`${perche.frase} ${perche.cosaFare}`);
      return;
    }

    // 🔴 L'AUDIO SI PREPARA DENTRO IL TOCCO, e non altrove: i browser
    //    aprono l'audio solo dentro un gesto di chi guarda. Creandolo al
    //    primo suono — che arriva da un evento del sistema, non da un dito
    //    — il suono resterebbe muto sul telefono, e a schermo non si
    //    vedrebbe niente.
    preparaSuoni();
    if (parlataRef.current) sbloccaVoce();
    suonatoRef.current = false;

    const rec = creaRiconoscitore();
    frasiRef.current = [];
    setFrasi([]);
    setParziale("");

    rec.onstart = () => setStato("Ti sto ascoltando. Di' pure tutto di fila.");
    // 🔴 IL SUONO ARRIVA QUI E NON AL TOCCO — 10/09/2026, Blocco 5.
    //    `onaudiostart` è il momento in cui l'audio entra DAVVERO. Un suono
    //    al tocco direbbe «sto registrando» anche quando il permesso è
    //    negato, il microfono è occupato da un'altra app, o la pagina non è
    //    su un indirizzo cifrato — e in tutti quei casi si parlerebbe a
    //    vuoto convinti del contrario.
    // ⚠️ E UNA VOLTA SOLA PER ACCENSIONE: il riconoscimento si chiude da sé
    //    dopo una pausa lunga e viene riaperto (vedi `onend` più sotto),
    //    quindi senza questa guardia il suono tornerebbe **in mezzo a una
    //    dettatura**, dove non dice niente di nuovo e interrompe.
    rec.onaudiostart = () => {
      setStato("Microfono aperto: parla pure.");
      if (!suonatoRef.current) {
        suonatoRef.current = true;
        suonoMicrofonoAperto();
      }
    };

    rec.onresult = (e) => {
      let corrente = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const testo = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          frasiRef.current = [...frasiRef.current, testo.trim()];
          setFrasi(frasiRef.current);
        } else {
          corrente += testo;
        }
      }
      setParziale(corrente);
    };

    // ⚠️ Nessun errore viene nascosto perché «di solito è innocuo»: è la
    //    lezione del 12/08, quando un errore trattato come silenzio
    //    produsse una pagina che non faceva niente e non lo diceva.
    rec.onerror = (e) => {
      const { frase, ferma } = fraseDelMicrofono(e.error);
      if (ferma) {
        setErrore(frase);
        spegni();
      } else {
        setStato(frase);
      }
    };

    // ⚠️ Il riconoscimento si chiude da sé dopo una pausa lunga, anche in
    //    continuo. Se l'ascolto è ancora acceso lo si riapre, altrimenti
    //    una pausa mentre si cerca un barattolo chiuderebbe la filza a
    //    metà — e la seconda parte andrebbe persa senza dire niente.
    rec.onend = () => {
      if (recRef.current === rec) {
        try {
          rec.start();
        } catch {
          setAscolto(false);
        }
      }
    };

    recRef.current = rec;
    setAscolto(true);
    try {
      rec.start();
    } catch (e) {
      setErrore(`Il microfono non si è aperto: ${e.message}`);
      spegni();
    }
  };

  const fermaEManda = () => {
    const testo = componiDettato(frasiRef.current, parziale);
    // ⚠️ IL SECONDO SUONO SOLO SE IL PRIMO C'È STATO: se il microfono non
    //    si era mai aperto, non c'è nessuna registrazione da chiudere — e
    //    un suono di fine su una cosa che non è mai cominciata direbbe che
    //    qualcosa è stato registrato.
    if (suonatoRef.current) suonoMicrofonoChiuso();
    spegni();
    setStato("");
    manda(testo);
  };

  // -------------------------------------------------------------------
  // Confermare e annullare
  // -------------------------------------------------------------------
  // 🔴 IL DOPPIO INVIO NON SI RENDE IMPROBABILE: SI RENDE IMPOSSIBILE.
  //    Il pulsante spento arriva al render dopo, e fra il tocco e il render
  //    chi non vede succedere niente ripreme — è quello che ha fatto Alessio
  //    la notte del 27/08 su un movimento di cassa. Questa guardia è
  //    SINCRONA: il secondo tocco non parte nemmeno.
  //    ⚠️ Il database ha comunque l'ultima parola (una cosa già eseguita
  //       viene respinta sotto blocco): qui si toglie il secondo giro di
  //       rete e il secondo messaggio, che è ciò che confonde chi guarda.
  // ⚠️ LA GUARDIA E L'ESITO VIVONO IN `useGestiAppunti` DALL'11/09/2026:
  //    gli stessi gesti si fanno anche dalla Dashboard, e due copie della
  //    stessa guardia divergerebbero al primo ritocco. Le regole sono
  //    quelle di prima, spostate e non riscritte — compresa quella del
  //    06/09: **solo la scrittura decide se è andata**, e la rilettura che
  //    viene dopo non può trasformare un sì riuscito in «non è stato
  //    scritto niente» (che inviterebbe a riprovare, cioè a scrivere due
  //    volte).
  // ⚠️ L'esito sta SULLA RIGA che è stata toccata, non in cima alla pagina:
  //    «un rifiuto lontano dal gesto è un rifiuto che non c'è», ed è la
  //    lezione del 17/08 pagata già una volta in Cassa.
  const { inAzione, esiti, approva, butta, scegli: scegliElemento, correggi: correggiElemento } = useGestiAppunti();

  // «Correggi» (12/11/2026): stessa guardia e stessa rilettura della scelta.
  const correggi = (appunto, elementoId, dati) => {
    setErrore("");
    return correggiElemento(appunto, elementoId, dati, rileggiRiscontro);
  };

  /**
   * Rimette a posto la schermata dopo un gesto RIUSCITO.
   *
   * 🔴 LA RILETTURA SI APPLICA SOLO ALLA DETTATURA CHE L'HA CHIESTA — trovato
   *    dalla revisione del diff, 11/09/2026. Mentre torna, si può già aver
   *    dettato un'altra cosa: senza il confronto sul numero, la lista della
   *    dettatura di prima prenderebbe il posto del riscontro nuovo.
   */
  const rileggiRiscontro = async () => {
    ricarica();
    const id = riscontro?.dettaturaId;
    if (!id) return;
    const azioni = await azioniDellaDettatura(id);
    if (azioni.length) {
      setRiscontro((r) => (r && r.dettaturaId === id ? { ...r, ...comeEAndata(azioni) } : r));
    }
  };

  const conferma = (appunto) => {
    setErrore("");
    return approva(appunto, rileggiRiscontro);
  };

  // ⚠️ Stessa guardia sincrona dell'approvazione, con la chiave dell'APPUNTO
  //    che contiene l'elemento: è lì che la scheda legge l'esito.
  const scegli = (appunto, elementoId, sceltaId) => {
    setErrore("");
    return scegliElemento(appunto, elementoId, sceltaId, rileggiRiscontro);
  };

  const annulla = (appunto) => {
    setErrore("");
    return butta(appunto, () => {
      ricarica();
      // Le righe di questo appunto spariscono anche dal riquadro di sopra:
      // altrimenti resterebbero li' come se aspettassero ancora.
      const suoi = new Set((appunto.elementi ?? []).map((e) => e.id));
      // ⚠️ E il titolo si rifà (prova con Alessio, 11/11/2026): restava
      //    «Un appunto da guardare prima di scriverlo» sopra un riquadro
      //    ormai vuoto, come se ci fosse ancora qualcosa da guardare.
      setRiscontro((r) => {
        if (!r) return r;
        const resto = r.daGuardare.filter((a) => !suoi.has(a.id));
        const fatte = r.fatte?.length ?? 0;
        return {
          ...r,
          daGuardare: resto,
          titolo:
            resto.length === 0 && fatte === 0
              ? "Appunto buttato: non ho scritto niente."
              : titoloDelRiscontro(fatte, resto.length),
        };
      });
    });
  };

  // -------------------------------------------------------------------
  // Scegliere di quale delle due cose si parlava
  // -------------------------------------------------------------------
  // ⚠️ NON È UNA SCELTA CHE SCRIVE: rifà la stessa domanda con il nome per
  //    intero, cioè un'altra lettura. Il modello non viene richiamato — la
  //    domanda l'aveva già capita — quindi non costa niente.
  const [inRisposta, setInRisposta] = useState(false);

  const scegliSoggetto = async (candidato) => {
    if (!risposta) return;
    setInRisposta(true);
    setErrore("");
    try {
      // ⚠️ Si porta dietro l'IDENTIFICATIVO di quello che è stato toccato,
      //    non solo il nome: due prodotti che si chiamano uguale li
      //    distingue solo quello.
      const domanda = { ...risposta.domanda, soggetto: candidato.soggetto, scelto: candidato.chiave };
      const { risposta: r } = await rispondiA(domanda);
      setRisposta((v) => ({ ...v, domanda, titolo: titoloDellaDomanda(domanda), r }));
    } catch (e) {
      setErrore(e.message);
    } finally {
      setInRisposta(false);
    }
  };

  // -------------------------------------------------------------------
  // Le chiavi della Scorciatoia
  // -------------------------------------------------------------------
  const mostraChiavi = () => {
    setApriChiavi((a) => !a);
    if (chiavi === null) leggi(chiaviVoce()).then(setChiavi);
  };

  const nuovaChiave = async () => {
    setErrore("");
    try {
      const c = await creaChiaveVoce(nomeChiave);
      setChiaveNuova(c);
      leggi(chiaviVoce()).then(setChiavi);
    } catch (e) {
      setErrore(e.message);
    }
  };

  const togliChiave = async (id) => {
    setErrore("");
    try {
      await revocaChiaveVoce(id);
      setChiaveNuova(null);
      leggi(chiaviVoce()).then(setChiavi);
    } catch (e) {
      setErrore(e.message);
    }
  };

  // 🔴 IL DOPPIONE — visto a schermo da Alessio, due volte. La stessa riga
  //    compariva in DUE riquadri: quello di quello che ha appena detto e
  //    quello delle cose che aspettano da prima, ognuno col suo «Sì,
  //    fallo». La prima volta ha creduto di aver parlato due volte; la
  //    seconda ha parlato una volta sola e il doppione c'era lo stesso.
  //
  // ⚠️ Comanda il riquadro di SOPRA, non quello di sotto: è quello che sta
  //    guardando adesso, e ha accanto il testo che ha appena detto. Le
  //    pendenze sono «quello che aspetta da PRIMA», e una riga di dieci
  //    secondi fa non è da prima.
  const giaSopra = new Set((riscontro?.daGuardare ?? []).map((a) => a.id));
  // ⚠️ UN APPUNTO SPARISCE DA QUI SOLO SE E' TUTTO GIA' SOPRA. Con
  //    il raggruppamento un appunto puo' contenere una riga appena detta e
  //    due di stamattina: nasconderlo per la prima farebbe sparire anche le
  //    altre due, che aspettano da prima e nessuno vedrebbe piu'.
  const daGuardareOra = (Array.isArray(attesa) ? attesa : []).filter(
    (a) => !(a.elementi ?? []).every((e) => giaSopra.has(e.id)),
  );

  // 🔴 GLI APPUNTI APPENA NATI — 09/09/2026, dal collaudo col telefono.
  //    Il riquadro diceva «li trovi qui sotto» e l'elenco di sotto li
  //    ESCLUDEVA apposta (la riga qui sopra): per vedere la scheda
  //    bisognava uscire da MEMO e rientrare. *Una schermata che dice
  //    dove guardare e non ci mette niente e' peggio di una che tace.*
  //
  //    ⚠️ LA REGOLA DEL 27/08 NON SI ROVESCIA: la stessa riga non sta in
  //    due riquadri. Quello che cambia e' DOVE sta — la scheda intera
  //    viene qui, dentro «Ne ho fatto un appunto», e l'elenco di sotto
  //    continua a non ripeterla.
  //
  // 🔴 E L'APPUNTO E' QUELLO DEL SERVER, non una copia messa insieme dal
  //    browser: e' la stessa riga che arriva da `appuntiDaApprovare()`,
  //    con dentro i candidati da toccare, l'essere approvabile e tutto
  //    il resto. Una scheda inventata qui sarebbe una promessa su cosa
  //    verra' scritto, fatta da chi non lo sa.
  const appenaFatti = (Array.isArray(attesa) ? attesa : []).filter(
    (a) => (a.elementi ?? []).length > 0 && (a.elementi ?? []).every((e) => giaSopra.has(e.id)),
  );

  // ⚠️ SI PORTA L'OCCHIO DOVE E' COMPARSA, e una volta sola: la chiave e'
  //    l'identificativo del primo appunto nuovo, non il fatto che ce ne
  //    siano. Senza, ogni ricarica della lista rifarebbe scorrere la
  //    pagina sotto le mani di chi sta leggendo.
  const primoNuovo = appenaFatti[0]?.id ?? null;
  useEffect(() => {
    if (!primoNuovo) return;
    const el = nuoviRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [primoNuovo]);
  const dettato = componiDettato(frasi, parziale);

  return (
    <div className="max-w-3xl mx-auto">
      {/* 🔴 IL RITORNO DOVE SI ERA — 11/09/2026. In cima, perché è la prima
          cosa che serve a chi ha cambiato idea; e mentre il microfono è
          acceso dice «Annulla»: toccarlo in quel momento spegne tutto e
          NON manda niente — quello che si era detto non diventa un
          appunto. */}
      {ritorno && (
        <Link
          to={ritorno.da}
          className="tocco-riga mb-2 inline-flex items-center rounded-lg px-2 -mx-1 testo-sala text-b58-terracotta-testo hover:underline"
        >
          ← {ascolto ? ritorno.annulla : ritorno.frase}
        </Link>
      )}
      {promemoria && (
        <BannerPromemoria promemoria={promemoria} occupato={inCorso}>
          <label className="block">
            <span className="testo-sala text-b58-charcoal-soft">
              Correggi o aggiungi quello che serve, poi fallo leggere. Se MEMO ti chiede qualcosa,
              scrivi la risposta qui e rimandalo.
            </span>
            <textarea
              value={testoPromemoria}
              onChange={(e) => setTestoPromemoria(e.target.value)}
              rows={3}
              maxLength={2000}
              className="testo-sala mt-1 w-full rounded-md border border-stone-300 p-2"
            />
          </label>
          <button
            type="button"
            onClick={mandaPromemoria}
            disabled={inCorso || ascolto || giaMandato || !testoPromemoria.trim()}
            className="tocco-azione testo-sala mt-2 rounded-lg bg-b58-inverso px-4 font-medium text-white disabled:opacity-50"
          >
            {inCorso ? "MEMO sta leggendo…" : giaMandato ? "Già mandato a MEMO" : "Fallo leggere a MEMO"}
          </button>
        </BannerPromemoria>
      )}
      <div className="mb-6">
        {/* 🔴 SI CHIAMA MEMO (27/08). Il titolo prende il nome, il pulsante
            «Premi e parla» no: quello è il gesto. */}
        {/* 🔴 IL «?» DENTRO IL TITOLO — 25/10/2026: stava sotto, su una riga
            sua, come in MEMO foto sotto il tetto di spesa (screenshot di
            Alessio). Un punto di domanda da solo non dice di cosa parla. */}
        <h1 className="font-display text-2xl md:text-3xl text-b58-charcoal">
          MEMO voce
          {/* ⚠️ Il testo va DENTRO il segno (11/09/2026): come `testo="…"`
              il componente non lo leggeva, e la spiegazione si apriva vuota. */}
          <Didascalia>
            Premi una volta per accendere il microfono, di&apos; tutto quello che ti serve di fila, poi
            ripremi per fermare. Quello che MEMO capisce con sicurezza lo scrive da sé; il resto te lo
            chiede.
          </Didascalia>
        </h1>
      </div>

      {errore && (
        <p className="testo-sala text-b58-terracotta-dark-testo mb-4 rounded-lg bg-b58-terracotta/10 px-3 py-2">
          {errore}
        </p>
      )}

      {/* ------------------------------------------------------------
          IL MICROFONO
          🔴 È il bersaglio più usato di questa schermata: sta a 1,2 cm
             reali (`.tocco-azione`), cioè il gesto principale, non un
             pulsantino. E il segno che sta ascoltando deve vedersi da
             lontano con le mani occupate: pulsante rosso, pulsazione,
             e la parola scritta accanto.
         ------------------------------------------------------------ */}
      <div className="rounded-xl border border-b58-cream-dark bg-b58-campo p-4 md:p-6">
        {/* 🔴 IL GESTO STA DOVE ARRIVA IL POLLICE — decisione di Alessio del
            27/08. Sul telefono questa è la barra in basso; sul computer resta
            esattamente dov'era.
            ⚠️ Misurato prima di spostarlo: il pulsante stava a **186 punti
               dal bordo alto** su uno schermo da 375, cioè nel terzo
               superiore — il punto più lontano dal pollice di chi tiene il
               telefono in una mano e un barattolo nell'altra. */}
        <BarraDelPollice spaziatore={false}>
        <button
          type="button"
          onClick={ascolto ? fermaEManda : accendi}
          disabled={inCorso}
          // ⚠️ «tocco-azione-grande»: 1,5 cm veri, decisi da Alessio il
          //    30/08 insieme allo stacco dal bordo. La misura sta in
          //    «index.css» perche' i pulsanti che la usano sono due, e due
          //    numeri scritti a mano si separano al primo ritocco.
          className={`tocco-azione-grande w-full rounded-xl px-4 font-medium transition-colors disabled:opacity-60 ${
            ascolto
              ? "bg-b58-terracotta text-white animate-pulse"
              : "bg-b58-inverso text-white hover:bg-b58-inverso-soft"
          }`}
        >
          <span className="testo-sala-lontano">
            {inCorso ? "Sto capendo…" : ascolto ? "◼ Ferma e manda" : "🎙 Premi e parla"}
          </span>
        </button>
        </BarraDelPollice>

        {/* 🔴 IL SEGNO CHE STA ASCOLTANDO — decisione di Alessio del 24/08 e
            ripetuta il 25/08: **bene visibile**. La notte del 27/08 ha
            parlato, gli è sembrato che non lo ascoltasse, e ha ripetuto
            tutto: il pallino da 3 mm accanto a una riga da 3,2 non si vede
            con le mani occupate e il telefono appoggiato.
            ⚠️ Tre segni insieme, e non è ridondanza: il pulsante che pulsa
               si vede da lontano, il pallino dice «adesso», e il CONTATORE
               delle frasi capite è l'unico che dimostra che sta capendo —
               un'animazione va avanti uguale anche se il microfono è morto. */}
        {ascolto && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-b58-terracotta/10 px-3 py-2">
            <span className="inline-block h-4 w-4 shrink-0 rounded-full bg-b58-terracotta animate-pulse" />
            <span className="testo-sala-lontano font-medium text-b58-terracotta-dark-testo">
              Ti sto ascoltando
            </span>
            <span className="testo-sala text-b58-charcoal-soft">
              {frasi.length === 0
                ? "parla pure, di' tutto di fila"
                : frasi.length === 1
                  ? "1 cosa sentita finora"
                  : `${frasi.length} cose sentite finora`}
            </span>
          </div>
        )}

        {/* V2: la risposta parlata si spegne qui, e la scelta vale per
            questo dispositivo. Dove il browser non ha voce, non compare. */}
        {vocePresente() && (
          <label className="tocco-riga mt-2 inline-flex items-center gap-2 testo-sala text-b58-charcoal-soft">
            <input
              type="checkbox"
              checked={parlata}
              onChange={(e) => {
                setParlata(e.target.checked);
                impostaRispostaParlata(e.target.checked);
              }}
            />
            Dimmi a voce le giacenze segnate
          </label>
        )}

        {stato && !ascolto && <p className="testo-sala mt-3 text-b58-charcoal-soft">{stato}</p>}

        {dettato && (
          <div className="mt-4 rounded-lg bg-b58-cream px-3 py-3">
            <p className="testo-sala text-b58-charcoal">
              {frasi.join(" ")}
              {parziale && <span className="text-b58-charcoal-soft"> {parziale}</span>}
            </p>
          </div>
        )}

        {!disponibile && (
          <div className="testo-sala mt-3 rounded-lg bg-b58-gold/15 ring-1 ring-b58-gold-dark/30 px-3 py-2">
            <p className="text-b58-charcoal font-medium">{perche.frase}</p>
            <p className="text-b58-charcoal-soft mt-0.5">{perche.cosaFare}</p>
          </div>
        )}

        {spesa && !nonLetto(spesa) && spesa.tetto_euro != null && (
          <p className="testo-sala mt-3 text-b58-charcoal-soft">
            MEMO, questo mese: {formatEUR(spesa.speso_euro)} su {formatEUR(spesa.tetto_euro)}.{" "}
            <Link to="/fotografa" className="text-b58-terracotta-testo hover:underline">
              Il tetto si cambia da qui →
            </Link>
          </p>
        )}
      </div>

      {chiede && !ascolto && (
        <div className="mt-6 rounded-xl border border-b58-gold-dark/40 bg-b58-gold/10 p-4 md:p-6">
          <h2 className="testo-sala-lontano font-medium text-b58-charcoal">{chiede.domanda}</h2>
          <p className="testo-sala mt-1 text-b58-charcoal-soft">
            Hai detto: «{chiede.testo}».{" "}
            {promemoria
              ? "Aggiungi la risposta nel campo del promemoria e rimandalo"
              : "Rispondimi col microfono"}
            : non ho segnato niente.
          </p>
        </div>
      )}

      {/* ------------------------------------------------------------
          LA RISPOSTA A UNA DOMANDA — niente da approvare, niente scritto
         ------------------------------------------------------------ */}
      {risposta && (
        <RispostaMemo
          titolo={risposta.titolo}
          testoDetto={risposta.testo}
          risposta={risposta.r}
          occupato={inRisposta}
          onScegli={scegliSoggetto}
          onChiediNellaChat={() => apriChat?.(risposta.testo)}
        />
      )}

      {/* ------------------------------------------------------------
          IL RISCONTRO — arriva ALLA FINE, e sono due elenchi
         ------------------------------------------------------------ */}
      {riscontro && (
        <div className="mt-6 rounded-xl border border-b58-cream-dark bg-b58-campo p-4 md:p-6">
          <h2 className="testo-sala-lontano font-medium text-b58-charcoal">{riscontro.titolo}</h2>
          <p className="testo-sala mt-1 text-b58-charcoal-soft">Hai detto: «{riscontro.testo}»</p>
          {riscontro.messaggio && (
            <p className="testo-sala mt-2 text-b58-charcoal-soft">{riscontro.messaggio}</p>
          )}

          {riscontro.fatte.length > 0 && (
            <ul className="mt-4 space-y-1">
              {riscontro.fatte.map((a) => (
                <li
                  key={a.id}
                  className="tocco-riga flex items-center gap-2 rounded-lg bg-b58-olive/10 px-3 testo-sala text-b58-charcoal"
                >
                  <span aria-hidden="true">✓</span>
                  <span>{a.frase}</span>
                </li>
              ))}
            </ul>
          )}

          {/* 🔴 QUI SI APPROVA L'APPUNTO — e fino al 09/09/2026 questa riga
              diceva il contrario. La regola di SPEC-0013 che la motivava
              resta però intera, e va letta per quello che vietava: qui
              c'era il «Sì, fallo» di **ogni riga**, e approvare una riga
              scavalcava il raggruppamento — si diceva sì a una voce di una
              lista senza vedere le altre due che ci stavano dentro.
              ⚠️ Quello che compare adesso non è una riga: è **l'appunto
                 intero**, la stessa scheda dell'elenco di sotto, con tutti
                 i suoi elementi sotto gli occhi. Il gesto è uno solo, e il
                 raggruppamento non si scavalca — cambia solo DOVE si legge.
              🔴 E il perché è un difetto misurato: il riquadro diceva «li
                 trovi qui sotto», e l'elenco di sotto li **escludeva**
                 apposta. Per vedere la scheda bisognava uscire da MEMO e
                 rientrare. *Una schermata che dice dove guardare e non ci
                 mette niente è peggio di una che tace.*
              ⚠️ La regola del 27/08 non si rovescia: la stessa riga NON sta
                 in due riquadri. L'elenco di sotto continua a non
                 ripeterla — risponde a *cosa aspetta da prima*, e una cosa
                 detta dieci secondi fa non aspetta da prima. */}
          {riscontro.daGuardare.length > 0 && (
            <div className="mt-4" ref={nuoviRef}>
              <h3 className="testo-sala font-medium text-b58-charcoal mb-2">
                {riscontro.daGuardare.length === 1
                  ? "Ne ho fatto un appunto:"
                  : `Ne ho fatti ${riscontro.daGuardare.length} appunti:`}
              </h3>

              {/* 🔴 LA SCHEDA INTERA, SUBITO. Prima qui c'era la sola frase
                  detta, e la scheda — coi candidati da toccare e con
                  «Approva» — compariva solo uscendo e rientrando.
                  ⚠️ Finche' la lista del server non e' arrivata resta la
                  frase: e' quello che si sa in quel momento, e inventare
                  una scheda al posto suo vorrebbe dire promettere cosa
                  verra' scritto senza averlo letto. */}
              {appenaFatti.length > 0 ? (
                <ul className="space-y-3">
                  {appenaFatti.map((a) => (
                    <AppuntoDaApprovare
                      key={a.id}
                      appunto={a}
                      occupato={inAzione === a.id}
                      esito={esiti[a.id]}
                      onApprova={() => conferma(a)}
                      onScarta={() => annulla(a)}
                      onScegli={(elementoId, sceltaId) => scegli(a, elementoId, sceltaId)}
                      onCorreggi={(elementoId, dati) => correggi(a, elementoId, dati)}
                    />
                  ))}
                </ul>
              ) : (
                <>
                  <ul className="space-y-1">
                    {riscontro.daGuardare.map((a) => (
                      <li key={a.id} className="testo-sala text-b58-charcoal">
                        · {a.frase}
                      </li>
                    ))}
                  </ul>
                  <p className="testo-sala mt-2 text-b58-charcoal-soft">
                    Sto rileggendo quello che ho scritto…
                  </p>
                </>
              )}

              <p className="testo-sala mt-2 text-b58-charcoal-soft">
                Non ho scritto niente nel gestionale: qui sopra ci sono i dati che scriverei.
              </p>
            </div>
          )}
        </div>
      )}

      {riscontro?.daGuardare?.length > 0 && (
        <p className="testo-sala mt-4 text-b58-charcoal-soft">
          Gli appunti restano da approvare: li ritrovi qui e in Dashboard.
        </p>
      )}

      {/* ------------------------------------------------------------
          QUELLO CHE ASPETTA DA PRIMA
          🔴 NIENTE SCADE. Questo elenco non si svuota da solo: è il
             «glielo si ricorda il giorno dopo» del mandato, fatto
             mostrando invece che cancellando.
         ------------------------------------------------------------ */}
      {nonLetto(attesa) ? (
        <p className="testo-sala mt-6 text-b58-terracotta-dark-testo">
          Non sono riuscito a leggere le cose che aspettano.{" "}
          <button type="button" onClick={ricarica} className="tocco-inline underline">
            Riprova
          </button>
        </p>
      ) : (
        daGuardareOra.length > 0 && (
          <div className="mt-6 rounded-xl border border-b58-cream-dark bg-b58-campo p-4 md:p-6">
            <h2 className="testo-sala-lontano font-medium text-b58-charcoal">
              {daGuardareOra.length === 1
                ? "Un appunto aspetta che tu lo guardi"
                : `${daGuardareOra.length} appunti aspettano che tu li guardi`}
            </h2>
            <ul className="mt-3 space-y-3">
              {daGuardareOra.map((a) => (
                <AppuntoDaApprovare
                  key={a.id}
                  appunto={a}
                  occupato={inAzione === a.id}
                  esito={esiti[a.id]}
                  onApprova={() => conferma(a)}
                  onScarta={() => annulla(a)}
                  onScegli={(elementoId, sceltaId) => scegli(a, elementoId, sceltaId)}
                  onCorreggi={(elementoId, dati) => correggi(a, elementoId, dati)}
                />
              ))}
            </ul>
          </div>
        )
      )}

      {/* ------------------------------------------------------------
          I DUE SUONI — 10/09/2026, Blocco 5 del mandato
         ------------------------------------------------------------
          🔴 SI PUÒ SPEGNERE, E LA SCELTA RESTA. Un suono che non si può
          togliere diventa un fastidio il giorno che si detta accanto a un
          cliente; e una preferenza che si dimentica a ogni ricarica è come
          non averla.
          ⚠️ La casella sta QUI e non in un pannello di impostazioni: è la
          schermata in cui il suono si sente, ed è l'unico posto in cui a
          qualcuno viene in mente di spegnerlo. */}
      <label className="tocco-riga mt-4 flex items-center gap-2 testo-sala text-b58-charcoal-soft">
        <input
          type="checkbox"
          checked={conSuoni}
          onChange={(e) => {
            accendiSuoni(e.target.checked);
            setConSuoni(e.target.checked);
          }}
        />
        Fai un suono quando il microfono si apre e quando finisce
      </label>

      {/* ------------------------------------------------------------
          LE CHIAVI DELLA SCORCIATOIA
         ------------------------------------------------------------ */}
      <div className="mt-6 rounded-xl border border-b58-cream-dark bg-b58-campo p-4 md:p-6">
        <button
          type="button"
          onClick={mostraChiavi}
          className="tocco-riga flex w-full items-center justify-between rounded-lg px-1 text-left"
        >
          <span className="testo-sala font-medium text-b58-charcoal">
            Parlare senza aprire il gestionale
          </span>
          <span aria-hidden="true" className="testo-sala text-b58-charcoal-soft">
            {apriChiavi ? "▲" : "▼"}
          </span>
        </button>

        {apriChiavi && (
          <div className="mt-3">
            <p className="testo-sala text-b58-charcoal-soft">
              Con una Scorciatoia dell'iPhone puoi dettare dall'orologio senza tirare fuori il
              telefono. Serve una chiave, e la chiave si vede una volta sola.
            </p>

            {/* 🔴 QUALE GESTIONALE, DETTO CON LE PAROLE — 27/08/2026, e
                Alessio ci ha perso una notte.
                Una chiave vale SOLO per il gestionale su cui è stata creata:
                creata sulla prova non apre il locale vero, e viceversa. Il
                gestionale lo sapeva già — l'indirizzo qui sotto è sempre
                stato quello giusto — ma lo diceva **in codice**
                (venti lettere a caso), che e illeggibile: chi lo incolla
                non ha modo di accorgersi di quale dei due sta guardando.
                ⚠️ E il modo in cui sbaglia è muto: la Scorciatoia risponde
                   «Questa chiave non vale», che sembra una chiave scritta
                   male e non un gestionale diverso. */}
            <p
              className={`testo-sala mt-2 rounded-lg px-3 py-2 ${
                ambienteCorrente().datiVeri
                  ? "bg-b58-charcoal/10 text-b58-charcoal"
                  : "bg-b58-terracotta/10 text-b58-terracotta-dark-testo"
              }`}
            >
              Quella che crei qui vale per <b>{ambienteCorrente().nome}</b>, e solo per
              quello. Se ne fai una mentre guardi l'altro gestionale, questa smette di
              funzionare — e la Scorciatoia dirà soltanto «Questa chiave non vale».
            </p>
            {/* ⚠️ MISURATO, non stimato: dentro il paragrafo questo gesto
                faceva 7,87 mm di altezza a 390 punti — sotto la soglia
                degli 8,5. Il testo resta uguale, il bersaglio cresce col
                padding: si tocca la riga, non le lettere.
                ⚠️ E LE ISTRUZIONI STANNO QUI DENTRO, non in un documento
                a parte: si seguono SUL TELEFONO mentre si costruisce la
                Scorciatoia, e mandarlo su un secondo schermo vorrebbe
                dire perdere il segno a ogni passo. */}
            <button
              type="button"
              onClick={() => setApriGuida((g) => !g)}
              className="tocco-riga mt-1 inline-flex items-center rounded-lg px-2 -mx-1 testo-sala text-b58-terracotta-testo hover:underline"
            >
              {apriGuida ? "Nascondi i passaggi" : "Come si fa, passo per passo →"}
            </button>

            {apriGuida && <GuidaScorciatoia />}

            {chiaveNuova && (
              <div className="mt-3 rounded-lg border border-b58-terracotta bg-b58-terracotta/5 p-3">
                <p className="testo-sala font-medium text-b58-charcoal">
                  Ecco la chiave «{chiaveNuova.nome}» per <b>{ambienteCorrente().nome}</b>.
                  Copiala adesso: non si vedrà più.
                </p>
                <code className="mt-2 block break-all rounded bg-b58-campo px-2 py-2 testo-sala">
                  {chiaveNuova.chiave}
                </code>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                value={nomeChiave}
                onChange={(e) => setNomeChiave(e.target.value)}
                // ⚠️ Bordo e fondo dei campi (notte del 28/10): il bordo color crema
                //    spariva sul fondo, e il campo non si vedeva.
                aria-label="A che dispositivo la dai"
                className="tocco-riga flex-1 min-w-0 rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 testo-sala text-b58-charcoal"
                placeholder="A che dispositivo la dai"
              />
              <button
                type="button"
                onClick={nuovaChiave}
                className="tocco-riga rounded-lg bg-b58-inverso px-4 testo-sala text-white"
              >
                Crea una chiave
              </button>
            </div>

            {Array.isArray(chiavi) && chiavi.length > 0 && (
              <ul className="mt-4 space-y-1">
                {chiavi.map((c) => (
                  <li
                    key={c.id}
                    className="tocco-riga flex flex-wrap items-center justify-between gap-2 rounded-lg bg-b58-cream px-3 testo-sala"
                  >
                    <span className={c.revocata_il ? "line-through text-b58-charcoal-soft" : ""}>
                      {c.nome} — {c.usi === 0 ? "mai usata" : `usata ${c.usi} volte`}
                      {c.revocata_il ? " · tolta" : ""}
                    </span>
                    {!c.revocata_il && (
                      <button
                        type="button"
                        onClick={() => togliChiave(c.id)}
                        className="tocco-riga rounded-lg px-3 text-b58-terracotta-dark-testo"
                      >
                        Togli
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* 🔴 LO SPAZIO DELLA BARRA SI RISERVA QUI, IN FONDO — 09/09/2026.
          La barra del microfono sta a meta' pagina, e il suo spaziatore
          teneva lo spazio li', dove non serve: misurato a 390x844,
          l'ultimo comando della pagina finiva 66 punti SOTTO la barra —
          un pulsante che non si puo' premere, e nessuno lo dice.
          ⚠️ L'altezza non e' scritta a mano: la pubblica la barra
          misurandosi, cosi' le due non possono separarsi al primo ritocco. */}
      <div aria-hidden="true" className="md:hidden" style={{ height: "var(--barra-pollice, 0px)" }} />
    </div>
  );
}

// ⚠️ Il gesto che CONFERMA e quello che ANNULLA stanno a più di 5 mm l'uno
//    dall'altro (`gap-3` non basterebbe: sono 1,62 mm veri). Qui la
//    distanza la fa `justify-between` con i due gesti agli estremi, e la
//    riga intera è alta 1,05 cm.
// 🔴 TRE DOMANDE, TRE RIGHE DIVERSE — e non sono tre frasi diverse.
//    Il gestionale scriveva «ho trovato due prodotti… non so quale intendi»
//    e sotto offriva **«Sì, fallo»**. Sì a cosa? Dove l'incertezza è su
//    QUALE, un pulsante unico è la risposta a una domanda che non è stata
//    fatta — e premerlo rifà la stessa cosa e fallisce di nuovo, perché
//    quello che manca non è un permesso: è un'informazione.
//
// ⚠️ CHE DOMANDA SIA lo dice il DATABASE (`azione_domanda`), non questa
//    schermata: riusa la funzione che già sa cosa manca. Deciderlo qui
//    sarebbe la seconda definizione della stessa cosa, e il giorno che le
//    due divergono la schermata offre un pulsante che il database rifiuta.

// I passaggi per costruire la Scorciatoia dell'iPhone.
//
// ⚠️ STANNO QUI E NON IN UN DOCUMENTO A PARTE, e la ragione è di merito:
//    si seguono SUL TELEFONO, con l'app Comandi rapidi aperta accanto.
//    Un file da aprire su un altro schermo si perde al terzo passaggio.
//    La stessa guida, per intero, sta anche in `docs/guide/SCORCIATOIA_VOCE.md`.
//
// ⚠️ L'indirizzo lo dice il gestionale invece di farlo scrivere a mano:
//    è la riga più facile da sbagliare, e sbagliandola non compare
//    nessun errore comprensibile — la Scorciatoia semplicemente non fa
//    niente.
function GuidaScorciatoia() {
  const indirizzo = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ascolta-voce`;
  // ⚠️ L'indirizzo è sempre stato quello del gestionale aperto — il difetto
  //    non era sbagliarlo, era non dire QUALE fosse: due indirizzi diversi
  //    si distinguono solo per venti lettere a caso in mezzo.
  const dove = ambienteCorrente();
  return (
    <div className="mt-3 rounded-lg bg-b58-cream px-3 py-3">
      <ol className="space-y-3">
        <li className="testo-sala text-b58-charcoal">
          <b>1.</b> Sull'iPhone apri <b>Comandi rapidi</b> e tocca <b>+</b> in alto a destra.
        </li>
        <li className="testo-sala text-b58-charcoal">
          <b>2.</b> «Aggiungi azione» → cerca <b>Detta testo</b>. Poi metti «Interrompi ascolto»
          su <b>Al tocco</b>: così puoi fare una pausa senza che si chiuda da solo.
        </li>
        <li className="testo-sala text-b58-charcoal">
          <b>3.</b> «Aggiungi azione» → cerca <b>Ottieni contenuto di URL</b>.
        </li>
        <li className="testo-sala text-b58-charcoal">
          {/* ⚠️ I due punti e non «di»: `nome` porta già l'articolo dentro
              («il locale vero», «il database di prova»), e «di il database»
              è quello che si legge a schermo se si scrive la preposizione.
              Visto guardando, non leggendo il codice. */}
          <b>4.</b> Nell'indirizzo incolla questo. È l'indirizzo di questo
          gestionale, cioè <b>{dove.nome}</b>:
          <code className="mt-1 block break-all rounded bg-b58-campo px-2 py-2">{indirizzo}</code>
        </li>
        <li className="testo-sala text-b58-charcoal">
          <b>5.</b> Apri la freccina <b>▸</b> di quell'azione e metti <b>Metodo: POST</b> e{" "}
          <b>Corpo richiesta: JSON</b>.
        </li>
        <li className="testo-sala text-b58-charcoal">
          <b>6.</b> Sotto «Corpo richiesta» fai due campi di testo:
          <br />• <b>testo</b> → scegli <b>Testo dettato</b> dalla barra sopra la tastiera (non
          scriverlo a mano: è il risultato del passo 2)
          <br />• <b>chiave</b> → la chiave che hai copiato qui sopra
        </li>
        <li className="testo-sala text-b58-charcoal">
          <b>7.</b> Dai il nome <b>MEMO</b> e tocca Fine. Dall'orologio lo trovi nell'app
          Comandi rapidi, e si può mettere sul quadrante.
        </li>
        {/* 🔴 IL PASSO CHE MANCAVA — 27/08/2026. Alessio ha costruito la
            Scorciatoia esattamente come dicevano i sette passi, ed è stata
            respinta prima di entrare. La causa non era nella Scorciatoia:
            era una porta chiusa a monte, e adesso è aperta. Qui resta la
            frase che riconosce quel rifiuto per nome, perché è l'unico che
            arriva in inglese e non si capisce di chi sia la colpa. */}
        <li className="testo-sala text-b58-charcoal">
          <b>8.</b> Provala dal telefono: se risponde <b>«ho capito…»</b> è a posto.
          <br />
          Se risponde <b>«Missing authorization header»</b> — o qualunque altra cosa in
          inglese — <b>non hai sbagliato niente tu</b>: è il gestionale che ha una
          porta chiusa dalla parte sua. Dimmelo e la riapro.
          <br />
          {/* 🔴 IL RIFIUTO CHE HA FATTO PERDERE UNA NOTTE (27/08). Dice
              «chiave» e sembra una chiave copiata male; le ragioni vere sono
              tre, e due non c'entrano con come l'hai copiata. */}
          Se risponde <b>«Questa chiave non vale»</b>, sono tre le cose
          possibili, in quest'ordine: la chiave è stata creata mentre guardavi{" "}
          <b>l'altro gestionale</b> (è il caso più frequente, e qui sopra c'è
          scritto quale stai guardando adesso); oppure l'hai copiata a metà —
          sono <b>32 caratteri</b>, senza spazi; oppure l'hai tolta dall'elenco
          qui sotto. In tutti e tre i casi si rifà: <b>Crea una chiave</b>, e la
          vecchia si toglie.
        </li>
      </ol>
      {/* 🔴 Il limite si dichiara dentro la guida, non solo nel riepilogo:
          chi la sta seguendo deve sapere che questo pezzo non l'ha ancora
          provato nessuno, altrimenti se non funziona cerca l'errore nei
          propri passaggi. */}
      <p className="testo-sala mt-3 text-b58-charcoal-soft">
        Quello che ancora nessuno ha provato è se la registrazione parte davvero <b>dal polso</b> e
        se regge <b>a schermo spento</b>. Dal telefono funziona di sicuro. Se dall'orologio non
        parte, dimmelo: non è un problema del gestionale, è di come iOS tratta quel comando.
      </p>
    </div>
  );
}
