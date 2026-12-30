import { describe, expect, it } from "vitest";
import { creaModifiche, decidi, stabile } from "../../supabase/functions/memo-chat/modifiche";
import { righeDellaScheda } from "../../src/lib/calcoli/schedaModifica";

const ID = "11111111-1111-4111-8111-111111111111";
const PROPOSTA = "22222222-2222-4222-8222-222222222222";
const CATALOGO = {
  tabelle: {
    events: { colonne: ["id", "title", "ora", "status"], si_inseriscono: ["title", "ora"], si_modificano: ["ora"], si_cancella: false },
  },
  operazioni: { nuova_versione_preventivo: { argomenti: "p_quote_id uuid", commento: "Crea una versione nuova del preventivo" } },
};

// Un database finto: annota ogni scrittura e risponde con le righe preparate.
function finto({ righe = [{ id: ID, title: "Serata", ora: "20:30:00" }], proposta = null, toccate = [{ id: ID }] } = {}) {
  const scritture = [];
  const catena = (tabella) => {
    let azione = "leggi";
    let dato = null;
    const esito = () => {
      if (azione !== "leggi") scritture.push({ tabella, azione, dato });
      if (tabella === "memo_proposte") return { data: azione === "insert" ? { id: PROPOSTA } : dato?.decisa_il ? proposta : null, error: null };
      return { data: azione === "leggi" ? righe : toccate, error: null };
    };
    const q = new Proxy({}, {
      get(_, m) {
        if (m === "then") return (ok, no) => Promise.resolve(esito()).then(ok, no);
        return (...a) => {
          if (["insert", "update", "delete"].includes(m)) { azione = m; dato = a[0] ?? null; }
          return q;
        };
      },
    });
    return q;
  };
  const rpc = async (nome, argomenti) => {
    if (nome === "memo_catalogo_scritture") return { data: CATALOGO, error: null };
    scritture.push({ rpc: nome, argomenti });
    return { data: null, error: null };
  };
  return { db: { from: catena, rpc }, scritture };
}

const salvata = (extra) => ({
  id: PROPOSTA, conversazione_id: ID, tipo: "modifica", nome: "events", valori: { ora: "21:00" }, righe: [ID],
  foto: [{ id: ID, title: "Serata", ora: "20:30:00" }], scheda: { spiegazione: "Serata alle 21" }, creata_il: new Date().toISOString(), ...extra,
});
const datiToccati = (s) => s.filter((x) => x.rpc || x.tabella !== "memo_proposte");

describe("MEMO propone, non esegue", () => {
  it("la proposta si salva e i dati non si toccano; la scheda mostra prima e dopo, senza codici", async () => {
    const { db, scritture } = finto();
    const proposte = [];
    const strumento = creaModifiche(db, CATALOGO, ID, proposte);
    await strumento("proponi_modifica", { tipo: "modifica", nome: "events", valori: { ora: "21:00" }, filtri: [{ colonna: "id", op: "eq", valore: ID }], spiegazione: "Serata alle 21" });
    expect(datiToccati(scritture)).toEqual([]);
    expect(proposte).toHaveLength(1);
    expect(proposte[0].scheda.diretta).toBe(true);
    expect(righeDellaScheda(proposte[0].scheda)).toEqual(["«Serata» — ora: 20:30:00 → 21:00"]);
  });

  it("rifiuta tavole, operazioni e campi fuori dal catalogo, e una modifica senza filtri", async () => {
    const strumento = creaModifiche(finto().db, CATALOGO, ID, []);
    const no = (input) => expect(strumento("proponi_modifica", { spiegazione: "x", ...input })).rejects.toThrow();
    await no({ tipo: "modifica", nome: "profiles", valori: { role: "x" }, filtri: [{ colonna: "id", op: "eq", valore: ID }] });
    await no({ tipo: "operazione", nome: "constructor", argomenti: {} });
    await no({ tipo: "modifica", nome: "events", valori: { status: "x" }, filtri: [{ colonna: "id", op: "eq", valore: ID }] });
    await no({ tipo: "modifica", nome: "events", valori: { ora: "21:00" }, filtri: [] });
    await no({ tipo: "cancella", nome: "events", filtri: [{ colonna: "id", op: "eq", valore: ID }] });
    await no({ tipo: "modifica", nome: "events", valori: { ora: "21:00" }, filtri: [{ colonna: "id", op: "or", valore: ID }] });
  });
});

describe("il Sì e il No di Alessio", () => {
  it("col Sì esegue ciò che è stato salvato", async () => {
    const { db, scritture } = finto({ proposta: salvata() });
    const esito = await decidi(db, PROPOSTA, true);
    expect(esito.stato).toBe("eseguita");
    expect(datiToccati(scritture)).toEqual([{ tabella: "events", azione: "update", dato: { ora: "21:00" } }]);
  });

  it("col No non tocca niente", async () => {
    const { db, scritture } = finto({ proposta: salvata() });
    expect((await decidi(db, PROPOSTA, false)).stato).toBe("rifiutata");
    expect(datiToccati(scritture)).toEqual([]);
  });

  it("non esegue: seconda risposta, proposta vecchia, dati cambiati", async () => {
    const casi = [
      [{ proposta: null }, "gia_decisa"],
      [{ proposta: salvata({ creata_il: "2020-01-01T00:00:00Z" }) }, "scaduta"],
      [{ proposta: salvata(), righe: [{ id: ID, title: "Serata", ora: "19:00:00" }] }, "non_riuscita"],
    ];
    for (const [opzioni, atteso] of casi) {
      const { db, scritture } = finto(opzioni);
      expect((await decidi(db, PROPOSTA, true)).stato).toBe(atteso);
      expect(datiToccati(scritture)).toEqual([]);
    }
  });

  it("se il permesso blocca in silenzio, non dice «fatto»", async () => {
    const { db } = finto({ proposta: salvata(), toccate: [] });
    expect((await decidi(db, PROPOSTA, true)).stato).toBe("non_riuscita");
  });

  it("un'operazione tolta dal catalogo non parte", async () => {
    const { db, scritture } = finto({ proposta: salvata({ tipo: "operazione", nome: "annota_email", valori: {} }) });
    expect((await decidi(db, PROPOSTA, true)).stato).toBe("non_riuscita");
    expect(datiToccati(scritture)).toEqual([]);
  });

  it("il confronto ignora l'ordine delle chiavi", () => {
    expect(stabile([{ a: 1, b: { c: 2, d: 3 } }])).toBe(stabile([{ b: { d: 3, c: 2 }, a: 1 }]));
  });
});

describe("la scheda parla italiano", () => {
  it("dice tavola, campo e date come nel gestionale, e non nasconde un campo che non conosce", async () => {
    const { cosaSiFa, righeDellaScheda } = await import("../../src/lib/calcoli/schedaModifica");
    const scheda = {
      tipo: "modifica",
      nome: "tasks",
      righe_toccate: 1,
      dettagli: [{ riga: "«Prova»", cambia: { due_date: { prima: "2027-01-08", dopo: "2027-01-11" }, campo_nuovo: { prima: null, dopo: "x" } } }],
    };
    expect(cosaSiFa(scheda)).toBe("Si modifica «Agenda e promemoria», righe: 1");
    expect(righeDellaScheda(scheda)).toEqual(["«Prova» — scadenza: 8 gennaio 2027 → 11 gennaio 2027", "«Prova» — campo nuovo: vuoto → x"]);
  });

  it("non trasforma in data un lotto, né sposta un giorno che non esiste", async () => {
    const { righeDellaScheda } = await import("../../src/lib/calcoli/schedaModifica");
    const dettagli = { supplier_batch_number: "2027-01-08", due_date: "2027-02-30" };
    expect(righeDellaScheda({ tipo: "inserisci", dettagli })).toEqual(["lotto del fornitore: 2027-01-08", "scadenza: 2027-02-30"]);
  });
});
