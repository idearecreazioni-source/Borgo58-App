// DOVE LEGGE E SCRIVE LA SCHERMATA «CONTI» (31/12/2026).
//
// La schermata è una sola, gli archivi sono due: su Casa la prima nota di quel
// database, dentro work la stanza privata. `scontrini` dice da dove vengono le
// foto da confermare; `conMemo` se ci sono anche MEMO e gli scontrini registrati.

import { getEntities } from "../../lib/api/entities";
import {
  cancellaDiCasa,
  cancellaRata,
  correggiDiCasa,
  creaRate,
  listMovimentiDiCasa,
  registraConCarta,
  registraDiCasa,
  sposta,
} from "../../lib/api/contiDiCasa";
import {
  aggiornaScadenzaPrevista,
  chiudiScadenzaPrevista,
  listScadenzePreviste,
  riapriScadenzaPrevista,
} from "../../lib/api/cash";
import * as stanza from "../../lib/api/contiPrivati";
import * as foto from "../../lib/api/scontriniPrivati";
import { SCONTRINI_DI_CASA } from "./scontriniDiCasa";

export const DI_CASA = {
  titolo: "Conti di casa",
  conMemo: true,
  scontrini: { ...SCONTRINI_DI_CASA, tutti: "/cassa/da-collocare" },
  apri: async () => (await getEntities()).srls.id,
  movimenti: (entityId) => listMovimentiDiCasa(entityId),
  registra: (campi) => registraDiCasa(campi),
  conCarta: (campi) => registraConCarta(campi),
  sposta: (campi) => sposta(campi),
  correggi: (movimento, campi, gemella) => correggiDiCasa(movimento, campi, gemella),
  cancella: (ids) => cancellaDiCasa(ids),
  riapriRata: (id) => riapriScadenzaPrevista(id),
  rate: {
    // Solo le rate nate qui: una scadenza che si ripete, segnata a MEMO, non si
    // chiude con «Pagata» (finirebbe per sempre).
    leggi: async (entityId) =>
      (await listScadenzePreviste(entityId)).filter((s) => s.ogni_mesi === 0 && s.mezzo === "cassa"),
    crea: (entityId, nuove) => creaRate(entityId, nuove),
    correggi: (id, campi) => aggiornaScadenzaPrevista(id, campi),
    cancella: (id) => cancellaRata(id),
    pagata: (id) => chiudiScadenzaPrevista(id),
  },
};

export const PRIVATO = {
  titolo: "Conti di casa",
  conMemo: false,
  scontrini: {
    leggi: () => foto.listScontriniPrivati(),
    storia: () => foto.storiaNegoziPrivati(),
    urlFoto: (path) => foto.urlFotoPrivata(path),
    fotografa: (pronta, chiave) => foto.fotografaScontrino(pronta, chiave),
    togli: (spesa) => foto.eliminaScontrinoPrivato(spesa),
    registra: (spesa, campi) => foto.registraScontrinoPrivato(spesa, campi),
  },
  apri: async () => "privato",
  movimenti: () => stanza.listMovimentiPrivati(),
  registra: (campi) => stanza.registraPrivato(campi),
  conCarta: (campi) => stanza.registraPrivatoConCarta(campi),
  sposta: (campi) => stanza.spostaPrivato(campi),
  correggi: (movimento, campi, gemella) => stanza.correggiPrivato(movimento, campi, gemella),
  cancella: (ids) => stanza.cancellaPrivati(ids),
  // La rata torna da pagare da sé: la spesa che la teneva non c'è più.
  riapriRata: async () => {},
  rate: {
    leggi: () => stanza.listRatePrivate(),
    crea: (_, nuove) => stanza.creaRatePrivate(nuove),
    correggi: (id, campi) => stanza.correggiRataPrivata(id, campi),
    cancella: (id) => stanza.cancellaRataPrivata(id),
    pagata: (id, movimentoId) => stanza.pagataRataPrivata(id, movimentoId),
  },
};
