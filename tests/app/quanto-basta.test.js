import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientAutenticato, credenziali, marchio, righeMie } from "./aiuto";

// «q.b.» (26/12/2026), coi permessi veri: senza stima non entra nel costo e il
// costo si dichiara parziale; con la stima conta come una riga normale.
const sonda = await clientAutenticato(credenziali().titolare);
const registro = await sonda.from("applied_migrations").select("version").eq("version", "20261226000009");
await sonda.auth.signOut({ scope: "local" });
if (registro.error) throw new Error(`Non riesco a leggere il registro delle migrazioni: ${registro.error.message}`);
const APPLICATA = registro.data.length === 1;
if (!APPLICATA) console.warn("⚠️  quanto-basta: la migrazione non è applicata qui, prove SALTATE.");

const MARCA = marchio("TEST-AUTO quanto basta");

describe.skipIf(!APPLICATA)("le righe «q.b.»", () => {
  let titolare;
  let mie;
  let ricetta;
  let ingrediente;
  let riga;

  beforeAll(async () => {
    titolare = await clientAutenticato(credenziali().titolare);
    mie = righeMie(titolare);

    // Un ingrediente alimentare già esistente, solo letto.
    const ing = await titolare
      .from("ingredients")
      .select("id, unit, name")
      .eq("alimentare", true)
      .limit(1)
      .single();
    if (ing.error) throw ing.error;
    ingrediente = ing.data;

    const r = await titolare
      .from("recipes")
      .insert({ name: MARCA, category: "primo", portions_yield: 2 })
      .select("id")
      .single();
    if (r.error) throw r.error;
    ricetta = mie.segna("recipes", r.data.id);
  });

  afterAll(async () => {
    await mie?.pulisci();
    await titolare?.auth.signOut({ scope: "local" });
  });

  const parziale = () =>
    titolare.from("v_ricette_costo_parziale").select("senza_stima").eq("recipe_id", ricetta).maybeSingle();

  it("senza «q.b.» una riga senza quantità è rifiutata", async () => {
    const r = await titolare
      .from("recipe_ingredients")
      .insert({ recipe_id: ricetta, ingredient_id: ingrediente.id, quantity: null, unit: ingrediente.unit });
    expect(r.error).not.toBeNull();
  });

  it("senza stima: entra, costa zero e il costo è parziale", async () => {
    const r = await titolare
      .from("recipe_ingredients")
      .insert({
        recipe_id: ricetta,
        ingredient_id: ingrediente.id,
        quantity: null,
        quanto_basta: true,
        unit: ingrediente.unit,
      })
      .select("id, quantity, quantita_lorda, waste_percentage")
      .single();
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ quantity: null, quantita_lorda: null });
    expect(Number(r.data.waste_percentage)).toBe(0);
    riga = r.data.id;

    const costo = await titolare.from("v_recipe_row_costs").select("costo").eq("recipe_ingredient_id", riga).single();
    expect(Number(costo.data.costo)).toBe(0);
    const p = await parziale();
    expect(p.data?.senza_stima).toEqual([ingrediente.name]);
  });

  it("con la stima il costo non è più parziale, e togliendola torna", async () => {
    const con = await titolare.from("recipe_ingredients").update({ quantity: 2 }).eq("id", riga).select("quantita_lorda").single();
    expect(con.error).toBeNull();
    expect(Number(con.data.quantita_lorda)).toBe(2);
    expect((await parziale()).data).toBeNull();

    const senza = await titolare.from("recipe_ingredients").update({ quantity: null }).eq("id", riga);
    expect(senza.error).toBeNull();
    expect((await parziale()).data?.senza_stima).toEqual([ingrediente.name]);
  });

  it("la copia della ricetta tiene il «q.b.»", async () => {
    const copia = await titolare.rpc("duplica_ricetta", { p_recipe_id: ricetta, p_nome: `${MARCA} copia` });
    expect(copia.error).toBeNull();
    mie.segna("recipes", copia.data.id);
    const righe = await titolare.from("recipe_ingredients").select("quantity, quanto_basta").eq("recipe_id", copia.data.id);
    expect(righe.data).toEqual([{ quantity: null, quanto_basta: true }]);
  });

  const corridoio = async (operazione, parametri) => {
    const r = await titolare.functions.invoke("operazioni-atomiche", { body: { operazione, parametri } });
    if (!r.error) return { dati: r.data?.risultato ?? null, errore: null };
    const corpo = await r.error.context?.json?.().catch(() => null);
    return { dati: null, errore: corpo?.errore ?? { messaggio: r.error.message } };
  };

  it("una bozza con un «q.b.» collegato diventa ricetta, con l'unità del magazzino", async () => {
    const b = await titolare
      .from("bozze_ricetta")
      .insert({ titolo: `${MARCA} bozza`, categoria: "primo", porzioni: 2 })
      .select("id")
      .single();
    expect(b.error).toBeNull();
    mie.segna("bozze_ricetta", b.data.id);
    const i = await titolare
      .from("bozze_ricetta_ingredienti")
      .insert({ bozza_id: b.data.id, posizione: 1, nome: "sale", ingredient_id: ingrediente.id, quanto_basta: true });
    expect(i.error).toBeNull();

    const p = await corridoio("promuovi_bozza_ricetta", {
      p_bozza_id: b.data.id,
      p_esito: "ricetta",
      p_gesto: crypto.randomUUID(),
    });
    expect(p.errore).toBeNull();
    mie.segna("recipes", p.dati.ricetta_id);
    const righe = await titolare
      .from("recipe_ingredients")
      .select("quantity, unit, quanto_basta")
      .eq("recipe_id", p.dati.ricetta_id);
    expect(righe.data).toEqual([{ quantity: null, unit: ingrediente.unit, quanto_basta: true }]);
  });

  it("un «q.b.» scritto a parole si collega senza quantità", async () => {
    const d = await titolare
      .from("ricetta_ingredienti_da_collegare")
      .insert({ recipe_id: ricetta, posizione: 9, nome: `${MARCA} pepe`, quanto_basta: true })
      .select("id")
      .single();
    expect(d.error).toBeNull();
    const r = await corridoio("collega_ingrediente_ricetta", { p_riga: d.data.id, p_ingredient_id: ingrediente.id });
    expect(r.errore).toBeNull();
    const nata = await titolare.from("recipe_ingredients").select("quantity, quanto_basta").eq("id", r.dati.riga_id).single();
    expect(nata.data).toEqual({ quantity: null, quanto_basta: true });
  });

  it("in «Estrapola» resta in elenco, senza numero e detto", async () => {
    const r = await titolare.rpc("estrapola_ricette", {
      p_scelte: [{ tipo: "ricetta", id: ricetta, porzioni: 2 }],
    });
    expect(r.error).toBeNull();
    const sua = r.data.find((v) => v.ingredient_id === ingrediente.id);
    expect(sua?.problema).toContain("q.b. senza stima");
  });
});
