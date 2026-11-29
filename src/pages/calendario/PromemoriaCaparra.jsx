import { useState } from "react";
import { formatDate, formatEUR } from "../../lib/constants";

export function testoCosaAccordato(dati) {
  const persone = `${dati.persone} ${Number(dati.persone) === 1 ? "persona" : "persone"}`;
  const menu = (dati.menu ?? []).map((riga) => riga.nome).filter(Boolean).join(", ");
  const extra = (dati.extra ?? [])
    .map((riga) => {
      const quantita = Number(riga.quantita);
      return `${quantita && quantita !== 1 ? `${quantita} × ` : ""}${riga.descrizione}`;
    })
    .filter(Boolean)
    .join(", ");

  return [persone, menu && `Menu: ${menu}`, extra && `In più: ${extra}`].filter(Boolean).join(" · ");
}

function dataOraStampa() {
  return new Intl.DateTimeFormat("it-IT", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Rome",
  }).format(new Date());
}

function Foglio({ dati, accordo, stampatoIl }) {
  const quando = [formatDate(dati.data_evento), dati.ora_evento?.slice(0, 5)].filter(Boolean).join(" · ");

  return (
    <section className="foglio-promemoria" data-foglio-promemoria>
      <header>
        <p className="marchio-promemoria">BORGO 58</p>
        <h2>Promemoria caparra</h2>
      </header>
      <dl className="dati-promemoria">
        <div><dt>Evento</dt><dd>{quando}</dd></div>
        <div><dt>Cliente</dt><dd>{dati.cliente}</dd></div>
        <div><dt>Cosa è stato accordato</dt><dd className="testo-accordato-stampa">{accordo}</dd></div>
        <div><dt>Totale concordato</dt><dd>{formatEUR(dati.totale)}</dd></div>
        <div>
          <dt>Caparra versata</dt>
          <dd>{formatEUR(dati.caparra)} <span className="registrata-il">registrata il {formatDate(dati.registrata_il)}</span></dd>
        </div>
        <div><dt>Residuo da saldare</dt><dd>{formatEUR(dati.residuo)}</dd></div>
      </dl>
      <div className="firma-promemoria">Timbro e firma</div>
      <p className="stampato-il">Stampato il {stampatoIl}</p>
    </section>
  );
}

export default function PromemoriaCaparra({ dati }) {
  const [accordo, setAccordo] = useState(() => testoCosaAccordato(dati));
  const [stampatoIl] = useState(dataOraStampa);

  return (
    <section className="stampa-promemoria mt-6" data-promemoria-caparra>
      <div className="controlli-promemoria print:hidden rounded-xl bg-b58-parchment ring-1 ring-b58-charcoal/10 p-6 mb-6">
        <h2 className="font-display testo-sala-titolo text-b58-charcoal">Anteprima promemoria caparra</h2>
        <label className="block testo-sala uppercase tracking-wide text-b58-charcoal-soft mt-4 mb-1" htmlFor="testo-accordato">
          Cosa è stato accordato
        </label>
        <textarea
          id="testo-accordato"
          aria-label="Cosa è stato accordato"
          value={accordo}
          onChange={(event) => setAccordo(event.target.value)}
          rows="3"
          className="w-full rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 py-2 testo-sala-grande text-b58-charcoal focus:outline-none focus:ring-2 focus:ring-b58-terracotta"
        />
        <button type="button" onClick={() => window.print()} className="tocco-campo rounded-lg bg-b58-azione hover:bg-b58-azione-dark text-b58-sul-colore testo-sala-grande px-4 py-2 mt-4">
          Stampa
        </button>
      </div>
      <div className="fogli-promemoria">
        <Foglio dati={dati} accordo={accordo} stampatoIl={stampatoIl} />
        <Foglio dati={dati} accordo={accordo} stampatoIl={stampatoIl} />
      </div>
    </section>
  );
}
