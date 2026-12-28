import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientAutenticato, credenziali, marchio, righeMie } from "./aiuto";

// Il segno della dose (28/12/2026) non si perde fra bozza, ricetta e
// collegamento al magazzino, coi permessi veri.
const sonda = await clientAutenticato(credenziali().titolare);
const registro = await sonda.from("applied_migrations").select("version").eq("version", "20261228000001");
await sonda.auth.signOut({ scope: "local" });
if (registro.error) throw new Error(`Non riesco a leggere il registro delle migrazioni: ${registro.error.message}`);
const APPLICATA = registro.data.length === 1;
if (!APPLICATA) console.warn("⚠️  segno-dose: la migrazione non è applicata qui, prove SALTATE.");

const MARCA = marchio("TEST-AUTO segno dose");
const SEGNO = { dose_origine: "convertito", da_provare: true, dose_originale: "2 cucchiai" };
const COLONNE = "dose_origine, da_provare, dose_originale, testo_originale";

describe.skipIf(!APPLICATA)("il segno della dose", () => {
  let titolare;
  let mie;
  let ingrediente;

  beforeAll(async () => {
    titolare = await clientAutenticato(credenziali().titolare);
    mie = righeMie(titolare);
    const ing = await titolare.from("ingredients").select("id, unit").eq("alimentare", true).limit(1).single();
    if (ing.error) throw ing.error;
    ingrediente = ing.data;
  });

  afterAll(async () => {
    await mie?.pulisci();
    await titolare?.auth.signOut({ scope: "local" });
  });

  const corridoio = async (operazione, parametri) => {
    const r = await titolare.functions.invoke("operazioni-atomiche", { body: { operazione, parametri } });
    if (!r.error) return { dati: r.data?.risultato ?? null, errore: null };
    const corpo = await r.error.context?.json?.().catch(() => null);
    return { dati: null, errore: corpo?.errore ?? { messaggio: r.error.message } };
  };

  it("passa dalla bozza alla ricetta, e poi col collegamento", async () => {
    const b = await titolare
      .from("bozze_ricetta")
      .insert({ titolo: `${MARCA} bozza`, categoria: "primo", porzioni: 2 })
      .select("id")
      .single();
    expect(b.error).toBeNull();
    mie.segna("bozze_ricetta", b.data.id);
    const righe = await titolare.from("bozze_ricetta_ingredienti").insert([
      {
        bozza_id: b.data.id,
        posizione: 1,
        nome: "collegato",
        ingredient_id: ingrediente.id,
        quantita: 2,
        unita: ingrediente.unit,
        testo_originale: "2 cucchiai di collegato",
        ...SEGNO,
      },
      {
        bozza_id: b.data.id,
        posizione: 2,
        nome: `${MARCA} amido`,
        quantita: 68,
        unita: "g",
        testo_originale: "2 cucchiai di amido",
        ...SEGNO,
      },
    ]);
    expect(righe.error).toBeNull();

    const p = await corridoio("promuovi_bozza_ricetta", {
      p_bozza_id: b.data.id,
      p_esito: "ricetta",
      p_gesto: crypto.randomUUID(),
    });
    expect(p.errore).toBeNull();
    mie.segna("recipes", p.dati.ricetta_id);

    const vere = await titolare.from("recipe_ingredients").select(COLONNE).eq("recipe_id", p.dati.ricetta_id);
    expect(vere.data).toEqual([{ ...SEGNO, testo_originale: "2 cucchiai di collegato" }]);

    const sciolta = await titolare
      .from("ricetta_ingredienti_da_collegare")
      .select(`id, ${COLONNE}`)
      .eq("recipe_id", p.dati.ricetta_id)
      .single();
    expect(sciolta.data).toMatchObject({ ...SEGNO, testo_originale: "2 cucchiai di amido" });

    const c = await corridoio("collega_ingrediente_ricetta", {
      p_riga: sciolta.data.id,
      p_ingredient_id: ingrediente.id,
    });
    expect(c.errore).toBeNull();
    const nata = await titolare.from("recipe_ingredients").select(COLONNE).eq("id", c.dati.riga_id).single();
    expect(nata.data).toEqual({ ...SEGNO, testo_originale: "2 cucchiai di amido" });
  });

  it("una provenienza inventata è rifiutata", async () => {
    const r = await titolare
      .from("recipes")
      .insert({ name: MARCA, category: "primo", portions_yield: 2 })
      .select("id")
      .single();
    expect(r.error).toBeNull();
    mie.segna("recipes", r.data.id);
    const i = await titolare
      .from("recipe_ingredients")
      .insert({ recipe_id: r.data.id, ingredient_id: ingrediente.id, quantity: 1, unit: ingrediente.unit, dose_origine: "boh" });
    expect(i.error).not.toBeNull();
  });
});
