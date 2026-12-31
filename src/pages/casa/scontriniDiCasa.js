// Gli scontrini su Casa (il PC): le spese «da collocare» del gestionale, che
// diventano movimenti di prima nota. Stessa forma di quelli della stanza privata.

import { idCategoria, segnaPagataConCarta, storiaNegozi } from "../../lib/api/contiDiCasa";
import { getEntities } from "../../lib/api/entities";
import { collocaSpesa, eliminaSpesa, listSpeseDaCollocare, togliFotoSpesa, urlFotoSpesa } from "../../lib/api/speseDaCollocare";
import { campiPer } from "../../lib/calcoli/daCollocare";

export const SCONTRINI_DI_CASA = {
  leggi: () => listSpeseDaCollocare(),
  storia: () => storiaNegozi(),
  urlFoto: (path) => urlFotoSpesa(path),
  togli: (spesa) => eliminaSpesa(spesa.id),
  registra: async (spesa, { campi, categoria, carta }) => {
    const causale_id = await idCategoria(categoria, "uscita");
    const inviati = campiPer("prima_nota", { ...campi, causale_id });
    const esito = await collocaSpesa(spesa.id, "prima_nota", inviati);
    let avviso = null;
    if (carta) {
      try {
        const { srls } = await getEntities();
        await segnaPagataConCarta(esito.movimento_id, {
          entityId: srls.id,
          importo: inviati.importo,
          data: inviati.data,
        });
      } catch (e) {
        avviso = `La spesa è nei conti ma risulta in contanti (${e.message}): fra gli scontrini registrati premi «Annulla la registrazione» e rifalla.`;
      }
    }
    let fotoRimasta = null;
    if (esito?.foto_da_togliere) {
      try {
        await togliFotoSpesa(spesa.id, esito.foto_da_togliere);
      } catch (e) {
        fotoRimasta = e.message;
      }
    }
    return { fotoRimasta, avviso };
  },
};
