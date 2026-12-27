import { readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientAutenticato, credenziali, marchio, righeMie } from "./aiuto";

// IL COLLEGAMENTO «PER CUCINARE», COI PERMESSI VERI — 27/12/2026.
// La verifica della migrazione gira come proprietaria e scavalca la RLS:
// che lo staff legga ma non scriva si prova solo da qui.
const VERSIONE = "20261227000001";

if (readdirSync("supabase/migrations").filter((f) => f.startsWith(`${VERSIONE}_`)).length !== 1) {
  throw new Error(`Non trovo UNA migrazione ${VERSIONE}.`);
}
const sonda = await clientAutenticato(credenziali().titolare);
const registro = await sonda.from("applied_migrations").select("version");
await sonda.auth.signOut({ scope: "local" });
if (registro.error) throw new Error(`Non riesco a leggere il registro: ${registro.error.message}`);
if ((registro.data ?? []).length === 0) throw new Error("Il registro è tornato VUOTO.");
const APPLICATA = registro.data.some((r) => r.version === VERSIONE);
if (!APPLICATA) console.warn(`⚠️  preparazioni-collegate: ${VERSIONE} non applicata qui, prove SALTATE.`);

const MARCA = marchio("TEST-AUTO collegate");

describe.skipIf(!APPLICATA)("le preparazioni collegate per cucinare, coi permessi veri", () => {
  let titolare;
  let staff;
  let mie;
  let piatto;
  let preparazione;
  let collegamento;

  beforeAll(async () => {
    titolare = await clientAutenticato(credenziali().titolare);
    staff = await clientAutenticato(credenziali().staff);
    mie = righeMie(titolare);
    const crea = async (riga) => {
      const r = await titolare.from("recipes").insert(riga).select("id").single();
      if (r.error) throw r.error;
      return mie.segna("recipes", r.data.id);
    };
    // La preparazione si segna per prima: si cancella DOPO il piatto.
    preparazione = await crea({
      name: `${MARCA} fonduta`,
      category: "primo",
      recipe_type: "preparazione",
      portions_yield: 1,
      yield_quantity: 1,
      yield_unit: "kg",
    });
    piatto = await crea({ name: `${MARCA} risotto`, category: "primo", portions_yield: 10 });
    const c = await titolare
      .from("recipe_preparazioni_collegate")
      .insert({ recipe_id: piatto, preparazione_id: preparazione, uso: "per mantecare", quantita: 250, unita: "g" })
      .select("id")
      .single();
    if (c.error) throw c.error;
    collegamento = c.data.id;
  });

  afterAll(async () => {
    await mie?.pulisci();
  });

  it("🔴 lo staff lo legge ma non lo scrive", async () => {
    const letto = await staff.from("recipe_preparazioni_collegate").select("uso").eq("id", collegamento);
    expect(letto.error).toBeNull();
    expect(letto.data).toHaveLength(1);

    const ins = await staff
      .from("recipe_preparazioni_collegate")
      .insert({ recipe_id: piatto, preparazione_id: preparazione });
    expect(ins.error).not.toBeNull();
    await staff.from("recipe_preparazioni_collegate").update({ uso: "cambiato" }).eq("id", collegamento);
    await staff.from("recipe_preparazioni_collegate").delete().eq("id", collegamento);

    const dopo = await titolare.from("recipe_preparazioni_collegate").select("uso").eq("id", collegamento).single();
    expect(dopo.data?.uso).toBe("per mantecare");
  });

  it("lo staff vede gli allergeni del piatto senza errori", async () => {
    const r = await staff.from("v_recipe_allergens").select("allergeni_da_verificare").eq("recipe_id", piatto).single();
    expect(r.error).toBeNull();
    expect(r.data?.allergeni_da_verificare).toBe(true);
  });

  it("il costo del piatto si dichiara parziale, e in carta non va", async () => {
    const v = await titolare.from("v_ricette_costo_parziale").select("*").eq("recipe_id", piatto).single();
    expect(v.data?.preparazioni_non_contate).toEqual([`${MARCA} fonduta`]);
    const r = await titolare.from("recipes").update({ pronta_per_carta: true }).eq("id", piatto);
    expect(r.error?.message ?? "").toMatch(/solo per cucinare/);
  });

  it("🔴 due ricette non finiscono una dentro l'altra", async () => {
    const r = await titolare
      .from("recipe_preparazioni_collegate")
      .insert({ recipe_id: preparazione, preparazione_id: piatto });
    expect(r.error).not.toBeNull();
  });
});
