// I CONTI DI CASA NON VANNO SU PROVA (31/12/2026, scelta di Alessio).
//
// La prova di ripristino carica sul progetto di prova un salvataggio di work.
// Le righe della stanza di casa si tolgono prima di caricarlo: le tabelle si
// ricreano e restano vuote. Il salvataggio su disco non cambia.

const DI_CASA = /^COPY casa_privata\.[^\n]*FROM stdin;\r?\n(?:(?!\\\.\r?$)[^\n]*\n)*\\\.\r?$/gm;

export const senzaDatiDiCasa = (sql) => sql.replace(DI_CASA, "");

/** I conteggi attesi: le tabelle di casa devono risultare vuote. */
export const attesiSenzaCasa = (conteggi) =>
  new Map([...conteggi].map(([nome, quante]) => [nome, nome.startsWith("casa_privata.") ? 0 : quante]));
