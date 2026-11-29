// IL TESTO «COSA È STATO ACCORDATO» si compone in UN posto solo (29/11/2026): qui. Il foglio stampato usa il testo
// dell'anteprima, quello eventualmente corretto. È anche il punto in cui, più avanti, «Controlla il testo» di MEMO
// (Fase A) si aggancia: fra «dati pronti» e la stampa. Non è costruito adesso.
// (In un file suo e non nel componente: un file di componenti non può esportare anche funzioni.)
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
