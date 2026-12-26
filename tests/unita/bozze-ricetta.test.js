import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buchiDellaBozza,
  daCompletare,
  rigaOriginale,
  nuovoGesto,
  quantitaDalCampo,
  statoLeggibile,
} from "../../src/lib/calcoli/bozzeRicetta";
import { VERSIONI_DA_REGISTRARE } from "../../scripts/contratto-preflight-rilascio.mjs";

// LE BOZZE DI RICETTA — le prove che non toccano niente (Fase 1A, 06/10/2026).
//
// ⚠️ La migrazione 20261006000001 NON è applicata da nessuna parte: quello che
//    accade nel database lo prova il suo blocco di verifica (quando verrà
//    applicata) e tests/app/bozze-ricetta.test.js (che fino ad allora si
//    spegne da solo e lo dice). Qui si prova ciò che si può provare senza
//    database: la regola dei buchi, che le due definizioni dicano le stesse
//    frasi, e che il browser passi SOLO dal corridoio.

const VERSIONE = "20261006000001";
const FILE = readdirSync("supabase/migrations").filter((f) => f.startsWith(`${VERSIONE}_`));
const SQL = FILE.length === 1 ? readFileSync(`supabase/migrations/${FILE[0]}`, "utf8") : "";
// Il corpo della funzione di promozione, e solo quello.
const corpoDi = (sql) =>
  sql.slice(
    sql.indexOf("create or replace function promuovi_bozza_ricetta("),
    sql.indexOf("$funzione$;", sql.indexOf("create or replace function promuovi_bozza_ricetta("))
  );
const CORPO = corpoDi(SQL);
// 🔴 25/10/2026: le frasi dei buchi si confrontano col corpo VIVO, cioè con
//    l'ULTIMA migrazione che riscrive la funzione — non con la prima. Con la
//    prima, togliere un buco dal modulo e dal database insieme farebbe
//    diventare rossa una prova che sta guardando il passato.
const ULTIMA = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .filter((f) =>
    readFileSync(`supabase/migrations/${f}`, "utf8").includes(
      "create or replace function promuovi_bozza_ricetta("
    )
  )
  .at(-1);
const SQL_ULTIMA = readFileSync(`supabase/migrations/${ULTIMA}`, "utf8");
const CORPO_VIVO = corpoDi(SQL_ULTIMA);
// Il codice del file, senza i commenti: un campo NOMINATO in una spiegazione non
// e' un campo mandato.
const API = readFileSync("src/lib/api/bozzeRicetta.js", "utf8").replace(/^\s*\/\/.*$/gm, "");
const CORRIDOIO = readFileSync("supabase/functions/operazioni-atomiche/index.ts", "utf8");

const BOZZA_COMPLETA = { categoria: "primo", porzioni: 4, buchi_dichiarati: [] };
const RIGA_BUONA = { nome: "guanciale", ingredient_id: "i1", quantita: 200, unita: "g" };
const PASSO_BUONO = { fase: "cottura", descrizione: "rosolare" };

describe("i buchi di una bozza", () => {
  it("una bozza completa non ne ha", () => {
    expect(buchiDellaBozza(BOZZA_COMPLETA, [RIGA_BUONA], [PASSO_BUONO], ["g", "kg"])).toEqual([]);
  });

  it("🔴 una quantità assente resta un buco, e uno zero dal campo NON diventa una quantità", () => {
    const riga = { ...RIGA_BUONA, quantita: null };
    expect(buchiDellaBozza(BOZZA_COMPLETA, [riga], [PASSO_BUONO], ["g"])).toEqual([
      "«guanciale»: quantita' mancante",
    ]);
    expect(quantitaDalCampo("")).toBeNull();
    expect(quantitaDalCampo("0")).toBeNull();
    expect(quantitaDalCampo("   ")).toBeNull();
    expect(quantitaDalCampo("1,5")).toBe(1.5);
  });

  it("🔴 un ingrediente NON collegato non è un buco: si cataloga com'è scritto (25/10/2026)", () => {
    const riga = { nome: "pecorino", ingredient_id: null, quantita: null, unita: "cucchiaio" };
    expect(buchiDellaBozza(BOZZA_COMPLETA, [riga], [PASSO_BUONO], ["g"])).toEqual([]);
  });

  it("su un ingrediente COLLEGATO quantità e unità non compresa si dicono, non si indovinano", () => {
    const riga = { nome: "pecorino", ingredient_id: "i2", quantita: null, unita: "cucchiaio" };
    expect(buchiDellaBozza(BOZZA_COMPLETA, [riga], [PASSO_BUONO], ["g"])).toEqual([
      "«pecorino»: quantita' mancante",
      "«pecorino»: unita' non compresa («cucchiaio»)",
    ]);
  });

  it("li nomina TUTTI insieme, anche quelli della bozza e dei passaggi", () => {
    const buchi = buchiDellaBozza(
      { categoria: null, porzioni: null, buchi_dichiarati: ["unità non capita al passo 2"] },
      [],
      [{ fase: null, descrizione: "  " }],
      ["g"]
    );
    expect(buchi).toEqual([
      "manca la categoria",
      "mancano le porzioni",
      "nessun ingrediente",
      "passaggio 1: manca la fase",
      "passaggio 1: manca la descrizione",
    ]);
  });

  it("un finger non nasce da una bozza", () => {
    expect(
      buchiDellaBozza({ ...BOZZA_COMPLETA, categoria: "finger_food" }, [RIGA_BUONA], [], ["g"])
    ).toEqual(["i finger si creano dal Ricettario: questa bozza non puo' diventarne uno"]);
  });

  it("il gesto nasce anche dove randomUUID non c'è (un indirizzo http:// del locale)", () => {
    const soloCasuale = { getRandomValues: (a) => a.fill(171) };
    expect(nuovoGesto(soloCasuale)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
    expect(nuovoGesto()).not.toBe(nuovoGesto());
  });

  it("«diventata ricetta» lo dice la promozione, non lo stato", () => {
    expect(statoLeggibile({ stato: "in_revisione", promossa_il: "2026-10-06T10:00:00Z" })).toBe(
      "Diventata ricetta"
    );
    expect(statoLeggibile({ stato: "scartata", promossa_il: null })).toBe("Scartata");
  });
});

describe("una preparazione o un finger si contano a resa, non a porzioni", () => {
  const PREP = { categoria: "dolce", tipo: "preparazione", buchi_dichiarati: [] };
  it("una preparazione senza resa ha un buco che dice la resa, e NON le porzioni", () => {
    const b = buchiDellaBozza(PREP, [RIGA_BUONA], [PASSO_BUONO], ["g"]);
    expect(b).toEqual(["manca la resa (quanto ne viene da una dose di questa preparazione)"]);
  });
  it("con la resa e l'unità non manca niente", () => {
    const b = buchiDellaBozza({ ...PREP, resa_quantita: 0.8, resa_unita: "kg" }, [RIGA_BUONA], [PASSO_BUONO], ["g"]);
    expect(b).toEqual([]);
  });
  it("la resa senza unità è ancora un buco", () => {
    const b = buchiDellaBozza({ ...PREP, resa_quantita: 0.8 }, [RIGA_BUONA], [PASSO_BUONO], ["g"]);
    expect(b).toHaveLength(1);
  });
  it("un finger dice «ricetta di finger»", () => {
    const b = buchiDellaBozza({ ...PREP, tipo: "finger" }, [RIGA_BUONA], [PASSO_BUONO], ["g"]);
    expect(b[0]).toContain("ricetta di finger");
  });
  it("una bozza senza tipo è un piatto: pretende le porzioni", () => {
    const b = buchiDellaBozza({ categoria: "primo", buchi_dichiarati: [] }, [RIGA_BUONA], [PASSO_BUONO], ["g"]);
    expect(b).toEqual(["mancano le porzioni"]);
  });
});

describe("🔴 le due definizioni dei buchi dicono le stesse frasi", () => {
  // Le parti fisse di ogni frase di src/lib/calcoli/bozzeRicetta.js devono
  // comparire nel corpo della funzione del database, che le fa rispettare.
  const FISSE = [
    "manca la categoria",
    "i finger si creano dal Ricettario: questa bozza non puo' diventarne uno",
    "mancano le porzioni",
    "manca la resa (quanto ne viene da una dose di questa ",
    "ricetta di finger",
    "preparazione",
    "nessun ingrediente",
    "»: quantita' mancante",
    "»: unita' mancante",
    "»: unita' non compresa («",
    ": manca la fase",
    ": manca la descrizione",
  ];
  const corpo = CORPO_VIVO.replace(/''/g, "'");

  it("il corpo della funzione si trova", () => {
    expect(FILE).toHaveLength(1);
    expect(CORPO.length).toBeGreaterThan(1000);
    expect(CORPO_VIVO.length).toBeGreaterThan(1000);
  });

  it("🔴 «non collegato» non è più un buco, né nel modulo né nel corpo vivo", () => {
    const modulo = readFileSync("src/lib/calcoli/bozzeRicetta.js", "utf8");
    expect(modulo).not.toContain("non collegato a un ingrediente");
    expect(corpo).not.toContain("non collegato a un ingrediente");
  });

  for (const f of FISSE) {
    it(`«${f}» c'è anche nel database`, () => {
      expect(corpo).toContain(f);
    });
  }

  it("e le stesse parti fisse sono quelle del modulo (nessuna frase solo da una parte)", () => {
    const modulo = readFileSync("src/lib/calcoli/bozzeRicetta.js", "utf8");
    for (const f of FISSE) expect(modulo).toContain(f);
  });
});

describe("la conferma passa solo dal corridoio", () => {
  it("🔴 l'operazione nuova è nell'elenco chiuso del corridoio", () => {
    const dentro = CORRIDOIO.slice(
      CORRIDOIO.indexOf("const OPERAZIONI = new Set(["),
      CORRIDOIO.indexOf("]);", CORRIDOIO.indexOf("const OPERAZIONI = new Set(["))
    );
    expect(dentro).toMatch(/^\s*"promuovi_bozza_ricetta",$/m);
  });

  it("il browser la chiede col nome giusto, attraverso eseguiOperazione", () => {
    expect(API).toMatch(/eseguiOperazione\(\s*"promuovi_bozza_ricetta"/);
  });

  it("🔴 dal browser nessuna scrittura sul Ricettario vero, e nessuna RPC diretta", () => {
    expect(API).not.toMatch(/from\(\s*"(recipes|recipe_ingredients|recipe_steps)"/);
    expect(API).not.toMatch(/\.rpc\(/);
    for (const f of ["BozzeList.jsx", "BozzaDetail.jsx"]) {
      const pagina = readFileSync(`src/pages/ricettario/${f}`, "utf8");
      expect(pagina, f).not.toMatch(/lib\/supabase/);
      expect(pagina, f).not.toMatch(/\.rpc\(|\.from\(/);
    }
  });

  it("i campi della promozione non partono mai dal browser", () => {
    // Si leggono (l'elenco mostra se una bozza è diventata ricetta), ma non
    // compaiono mai come campi di una scrittura.
    expect(API).not.toMatch(/(promossa_il|gesto_promozione|ricetta_id)s*:/);
    expect(API).not.toContain("gesto_promozione");
    const campi = API.slice(API.indexOf("const CAMPI_BOZZA"), API.indexOf("];", API.indexOf("const CAMPI_BOZZA")));
    expect(campi).not.toMatch(/promossa_il|ricetta_id|stato/);
  });
});

describe("🔴 tipo e resa arrivano davvero al database", () => {
  it("sono fra i campi che la scrittura lascia passare", () => {
    const campi = API.slice(API.indexOf("const CAMPI_BOZZA"), API.indexOf("];", API.indexOf("const CAMPI_BOZZA")));
    for (const c of ["tipo", "resa_quantita", "resa_unita"]) expect(campi).toContain(`"${c}"`);
  });
});

describe("la migrazione delle bozze", () => {
  it("viene dopo tutte, e NON fa parte delle 17 dell'allineamento", () => {
    expect(VERSIONE > "20260929000001").toBe(true);
    expect(VERSIONI_DA_REGISTRARE).not.toContain(VERSIONE);
    expect(Math.max(...VERSIONI_DA_REGISTRARE.map(Number))).toBeLessThan(Number(VERSIONE));
  });

  it("le ricette nascono in un posto solo: dentro la funzione di promozione", () => {
    const fuori = SQL.replace(CORPO, "");
    expect((SQL.match(/insert into recipes\b/g) ?? []).length).toBe(1);
    expect(fuori).not.toMatch(/insert into (recipes|recipe_ingredients|recipe_steps)\b/);
  });

  it("nessun ingrediente viene creato fuori dalla verifica", () => {
    const primaDellaVerifica = SQL.slice(0, SQL.indexOf("do $verifica$"));
    expect(primaDellaVerifica).not.toMatch(/insert into ingredients\b/);
    expect(CORPO).not.toMatch(/insert into ingredients\b/);
  });

  it("la promozione ha il portiere, e l'unica concessione è quella del corridoio", () => {
    expect(CORPO).toMatch(/if not is_titolare\(\) then/);
    expect(SQL).toMatch(
      /revoke all on function promuovi_bozza_ricetta\(uuid, text, uuid\) from public, anon, authenticated;/
    );
    const concessioni = SQL.match(/grant execute on function promuovi_bozza_ricetta[^;]*;/g) ?? [];
    expect(concessioni).toEqual([
      "grant execute on function promuovi_bozza_ricetta(uuid, text, uuid) to authenticated;",
    ]);
    expect(SQL).not.toMatch(/to anon\b/);
  });

  it("le tre tabelle sono titolare-only", () => {
    for (const t of ["bozze_ricetta", "bozze_ricetta_ingredienti", "bozze_ricetta_passaggi"]) {
      expect(SQL).toContain(`alter table ${t} enable row level security;`);
      expect(SQL).toMatch(
        new RegExp(`create policy ${t}_titolare_all on ${t}\\s+for all to authenticated\\s+using \\(\\(select is_titolare\\(\\)\\)\\) with check \\(\\(select is_titolare\\(\\)\\)\\);`)
      );
    }
  });

  it("dal browser non si dichiara una promozione: le colonne non sono concesse", () => {
    const grant = SQL.match(/grant (insert|update) \(([^)]*)\)\s+on bozze_ricetta to authenticated;/g) ?? [];
    expect(grant).toHaveLength(2);
    for (const g of grant) expect(g).not.toMatch(/promossa_il|ricetta_id|gesto_promozione/);
  });

  it("il doppio tocco: lo stesso gesto ripetuto riceve la stessa ricetta, prima di qualunque scrittura", () => {
    const ripetuto = CORPO.indexOf("if v_bozza.gesto_promozione = p_gesto then");
    expect(ripetuto).toBeGreaterThan(-1);
    expect(CORPO.indexOf("for update")).toBeLessThan(ripetuto);
    expect(ripetuto).toBeLessThan(CORPO.indexOf("insert into recipes"));
  });

  it("si registra col proprio numero e porta il blocco di verifica annullato", () => {
    expect(SQL).toMatch(new RegExp(`values \\('${VERSIONE}', 'le_bozze_di_ricetta'\\)`));
    expect(SQL).toContain("raise exception 'ZZ_ANNULLA';");
    expect(SQL).toContain("perform pretendi_nessun_residuo(v_foto, ");
  });
});

// ⚠️ FINO AL 10/10/2026 QUI SI PRETENDEVA IL CONTRARIO: «nessun collegamento
//    alle bozze finché non è installata». La condizione si è avverata: la
//    20261010000001 porta le tabelle delle bozze, e la consegna dell'
//    importazione da link le installa insieme al collegamento. Resta vera la
//    ragione di allora — non offrire una schermata rotta — e la si sorveglia
//    da qui in poi chiedendo che il collegamento ci sia SOLO per il titolare.
describe("la schermata è nel Ricettario, e solo per il titolare", () => {
  it("il collegamento alle bozze sta dentro il blocco del titolare", () => {
    const home = readFileSync("src/pages/ricettario/RicettarioHome.jsx", "utf8");
    const i = home.indexOf('to="/ricettario/bozze"');
    expect(i).toBeGreaterThan(-1);
    const prima = home.slice(0, i);
    expect(prima.lastIndexOf("{isTitolare && (")).toBeGreaterThan(prima.lastIndexOf(")}"));
  });

  it("la rotta resta protetta dal titolare", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toMatch(/path="\/ricettario\/bozze" element=\{<RequireTitolare>/);
  });
});

describe("le segnalazioni non bloccano, ma le quantità mancanti si vedono (26/12)", () => {
  const riga = (altro) => ({ nome: "farina", quantita: null, unita: null, ingredient_id: null, nota: null, testo_originale: "- farina 00", ...altro });

  it("una segnalazione aperta non è più un buco", () => {
    const bozza = { categoria: "primo", porzioni: 2, buchi_dichiarati: ["da rivedere"] };
    expect(buchiDellaBozza(bozza, [riga()], [], ["g"])).toEqual([]);
  });

  it("senza quantità è «da completare», «q.b.» no; «più q.b.» con un numero sì", () => {
    expect(daCompletare([riga()])).toEqual(["farina"]);
    expect(daCompletare([riga({ nota: "q.b.", testo_originale: "farina q.b." })])).toEqual([]);
    expect(daCompletare([riga({ nota: "q.b.", testo_originale: "100 g di farina più q.b." })])).toEqual(["farina"]);
  });

  it("l'originale si mostra senza trattino, e non per «2 uova»", () => {
    expect(rigaOriginale(riga())).toBe("Nell'originale: farina 00");
    expect(rigaOriginale({ nome: "uova", quantita: 2, unita: null, testo_originale: "2 uova" })).toBeNull();
    expect(rigaOriginale({ nome: "olio", quantita: 4, unita: null, testo_originale: "4 cucchiai di olio" })).toBe(
      "Nell'originale: 4 cucchiai di olio",
    );
  });
});

describe("«q.b.» col tasto (26/12/2026)", () => {
  const bozza = { categoria: "primo", porzioni: 4, tipo: "piatto_finito" };

  it("una riga collegata «q.b.» senza stima non è un buco", () => {
    const righe = [{ nome: "Sale", ingredient_id: "x", quantita: null, unita: null, quanto_basta: true }];
    expect(buchiDellaBozza(bozza, righe, [], ["g"])).toEqual([]);
  });

  it("senza il tasto la quantità resta pretesa", () => {
    const righe = [{ nome: "Sale", ingredient_id: "x", quantita: null, unita: "g" }];
    expect(buchiDellaBozza(bozza, righe, [], ["g"])).toContain("«Sale»: quantita' mancante");
  });

  it("col tasto acceso non è «da completare»", () => {
    expect(daCompletare([{ nome: "Pepe", quantita: null, quanto_basta: true }])).toEqual([]);
  });
});
