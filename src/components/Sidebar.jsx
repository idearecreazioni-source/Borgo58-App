import { NavLink, useLocation } from "react-router-dom";
import Logo from "./Logo";
import Icon from "./Icon";
import { MODULES, VOCI_DI_CASA } from "../data/modules";
import { ambienteCorrente } from "../lib/ambiente";
import { useAuth } from "../context/AuthContext";
import useStanzaDiCasa from "./useStanzaDiCasa";
import { INDIRIZZO_MEMO, statoVersoMemo } from "../lib/calcoli/ritornoMemo";
import { SCELTE_TEMA, useTema } from "../lib/tema";

// Chiaro o scuro (27/10/2026): sta nel piede del menu, accanto a «Esci»,
// perché qui la si trova da ogni schermata e si cambia anche a metà serata.
// ⚠️ Dal 29/10/2026 la pagina delle impostazioni c'è (`/impostazioni`), ma
//    Alessio ci ha spostato SOLO lo schermo dell'apparecchio: «chiaro/scuro
//    resta nel piede del menu». Lo schermo si sceglie una volta sola e fisso
//    qui rubava spazio.
function SceltaTema() {
  const [scelta, scegli] = useTema();
  return (
    <div role="group" aria-labelledby="titolo-tema" className="mb-3 px-3">
      <p id="titolo-tema" className="testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft/80 mb-1">
        Aspetto
      </p>
      <div className="flex flex-wrap gap-1">
        {SCELTE_TEMA.map((t) => (
          <button
            key={t.valore}
            type="button"
            aria-pressed={scelta === t.valore}
            onClick={() => scegli(t.valore)}
            className={`tocco-bottone rounded-lg px-3 testo-sala transition-colors ${
              scelta === t.valore
                ? "bg-b58-azione text-b58-sul-colore"
                : "text-b58-charcoal-soft ring-1 ring-b58-charcoal/15 hover:bg-b58-cream-dark"
            }`}
          >
            {t.etichetta}
          </button>
        ))}
      </div>
    </div>
  );
}

// `sopra`: un avviso da mostrare in cima al menu, sotto il logo (12/09/2026:
// «stai registrando», quando si tocca una voce a microfono acceso). Sta
// dentro il menu e non sopra la pagina, perché riguarda il tocco appena fatto.
export default function Sidebar({ onNavigate, sopra = null }) {
  const { logout, isTitolare } = useAuth();
  const location = useLocation();
  const stanza = useStanzaDiCasa(isTitolare && ambienteCorrente().genere !== "casa");

  // Lo staff vede solo i moduli a lui consentiti — le voci riservate non
  // compaiono affatto (§3.5), non sono solo bloccate.
  // ⚠️ Chi ha le proprie porte già in cima al menu non compare una seconda
  //    volta qui sotto: MEMO ne ha due, ed erano tre voci per lo stesso
  //    modulo (27/08).
  const visibleModules = MODULES.filter(
    (m) => (isTitolare || m.staffVisible) && !m.porte
  );
  // ⚠️ I moduli messi da parte (11/10/2026: l'Agricolo, finché l'azienda
  //    agricola non nasce) restano raggiungibili, ma in fondo e separati:
  //    non devono stare fra i gesti di tutti i giorni.
  const inUso = visibleModules.filter((m) => !m.daParte);
  const daParte = visibleModules.filter((m) => m.daParte);

  // 🔴 ANCHE QUESTE SONO RIGHE DA TOCCARE (22/08). Misuravano 5,07 mm di
  // altezza e 1,89 di testo: sul computer è un menu, ma **sugli schermi
  // stretti questo elenco È il menu che si apre col pulsante in alto**, e
  // lì si preme col dito.
  //
  // ⚠️ Nessuno dei due giri di misure poteva vederle, ed è un limite del
  // metodo più che una dimenticanza: il censimento guardava dentro
  // `<main>`, cioè **la schermata**. La barra e la testata stanno fuori —
  // in nessuna schermata e in tutte.
  const linkClasses = ({ isActive }) =>
    `tocco-bottone flex items-center gap-3 rounded-lg px-3 testo-sala transition-colors ${
      isActive
        ? "bg-b58-azione text-b58-sul-colore"
        : "text-b58-charcoal-soft hover:bg-b58-cream-dark"
    }`;

  return (
    <div className="flex h-full flex-col bg-b58-parchment">
      <div className="px-4 pt-6 pb-4">
        <Logo />
      </div>

      {sopra}

      <nav aria-label="Menu principale" className="flex-1 overflow-y-auto px-3 space-y-1">
        {ambienteCorrente().genere === "casa" ? (
          VOCI_DI_CASA.map((v) => (
            <NavLink
              key={v.route}
              to={v.route}
              state={v.route === INDIRIZZO_MEMO ? statoVersoMemo(location) : undefined}
              onClick={onNavigate}
              className={linkClasses}
            >
              <Icon name={v.icon} className="w-4 h-4" />
              {v.nome}
            </NavLink>
          ))
        ) : (
          <>
        <NavLink to="/dashboard" end onClick={onNavigate} className={linkClasses}>
          <Icon name="box" className="w-4 h-4" />
          Dashboard
        </NavLink>

        {/* ⚠️ Fuori dai moduli e in alto, perché è un gesto che parte da
            qualunque punto: si fotografa quello che si ha in mano, e il
            posto dove finirà lo dice l'assistente. Solo il titolare. */}
        {isTitolare && (
          <NavLink to="/da-sistemare" onClick={onNavigate} className={linkClasses}>
            <Icon name="box" className="w-4 h-4" />
            Da sistemare
          </NavLink>
        )}

        {isTitolare && (
          <NavLink to="/fotografa" onClick={onNavigate} className={linkClasses}>
            <Icon name="box" className="w-4 h-4" />
            MEMO foto
          </NavLink>
        )}

        {/* ⚠️ Accanto a «Fotografa» e per la stessa ragione: è un gesto che
            parte da qualunque punto — di solito in cella, con le mani
            occupate — e dove finisce quello che si dice lo decide
            l'assistente. Solo il titolare, come la foto. */}
        {/* ⚠️ E PORTA CON SÉ DA DOVE SI PARTE (11/09/2026): è la stessa
            porta del pulsante in testata, e sul computer è l'unica — la
            testata lì non c'è. Due porte per lo stesso posto che si
            comportassero in due modi sarebbero due gesti da imparare. */}
        {isTitolare && (
          <NavLink
            to={INDIRIZZO_MEMO}
            state={statoVersoMemo(location)}
            onClick={onNavigate}
            className={linkClasses}
          >
            <Icon name="box" className="w-4 h-4" />
            MEMO voce
          </NavLink>
        )}

        <div className="pt-4 pb-1 px-3 testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft/60">
          Moduli
        </div>

        {inUso.map((m) => (
          <NavLink
            key={m.id}
            to={m.route ?? `/moduli/${m.id}`}
            onClick={onNavigate}
            className={linkClasses}
          >
            <Icon name={m.icon} className="w-4 h-4" />
            <span className="truncate">{m.name}</span>
          </NavLink>
        ))}

        {stanza === "mia" && (
          <NavLink to="/stanza-casa" onClick={onNavigate} className={linkClasses}>
            <Icon name="box" className="w-4 h-4" />
            Casa (privato)
          </NavLink>
        )}

        {daParte.length > 0 && (
          <div className="pt-4 pb-1 px-3 testo-sala font-medium uppercase tracking-wide text-b58-charcoal-soft/60">
            Messo da parte
          </div>
        )}
        {daParte.map((m) => (
          <NavLink
            key={m.id}
            to={m.route ?? `/moduli/${m.id}`}
            onClick={onNavigate}
            className={(stato) => `${linkClasses(stato)} opacity-70`}
          >
            <Icon name={m.icon} className="w-4 h-4" />
            <span className="truncate">{m.name}</span>
          </NavLink>
        ))}
          </>
        )}
      </nav>

      <div className="px-3 py-4 border-t border-b58-charcoal/10">
        <SceltaTema />
        {/* Impostazioni ed Esci sulla stessa riga: due voci piccole, che si
            toccano di rado (29/10/2026). Il link passa dal controllo del
            microfono del telaio come ogni altra voce del menu. */}
        <div className="flex gap-1">
          <NavLink
            to="/impostazioni"
            onClick={onNavigate}
            // ⚠️ Mai verde, nemmeno quando la pagina è aperta: Alessio la
            //    vuole uguale a «Esci» (30/10/2026). È una voce di servizio,
            //    non un modulo del menu.
            className="tocco-bottone flex-1 min-w-0 flex items-center rounded-lg px-3 testo-sala text-b58-charcoal-soft hover:bg-b58-cream-dark transition-colors"
          >
            Impostazioni
          </NavLink>
          {/* `data-esci`: anche uscire chiude MEMO, quindi a microfono acceso
              il telaio chiede prima (12/09/2026). */}
          <button
            data-esci=""
            onClick={logout}
            className="tocco-bottone flex-1 min-w-0 text-left flex items-center rounded-lg px-3 testo-sala text-b58-charcoal-soft hover:bg-b58-cream-dark transition-colors"
          >
            Esci
          </button>
        </div>
      </div>
    </div>
  );
}
