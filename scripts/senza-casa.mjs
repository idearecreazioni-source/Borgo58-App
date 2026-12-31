// I CONTI DI CASA NON VANNO SU PROVA (31/12/2026, scelta di Alessio).
//
// La prova di ripristino carica sul progetto di prova un salvataggio di work.
// Le righe della stanza di casa si tolgono prima di caricarlo: le tabelle si
// ricreano e restano vuote. Il salvataggio su disco non cambia.

const DI_CASA = /^COPY casa_privata\.[^\n]*FROM stdin;\r?\n(?:(?!\\\.\r?$)[^\n]*\n)*\\\.\r?$/gm;

export function senzaDatiDiCasa(sql) {
  const uscita = sql.replace(DI_CASA, "");
  // Un blocco senza la sua fine (copia troncata) passerebbe: meglio fermarsi.
  if (/^COPY casa_privata\./m.test(uscita)) {
    throw new Error("Nella copia c'è un blocco dei conti di casa incompleto: non carico niente.");
  }
  return uscita;
}

/** I conteggi attesi: le tabelle di casa devono risultare vuote. */
export const attesiSenzaCasa = (conteggi) =>
  new Map([...conteggi].map(([nome, quante]) => [nome, nome.startsWith("casa_privata.") ? 0 : quante]));
