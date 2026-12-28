import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clientAutenticato, credenziali, marchio, righeMie } from "./aiuto";

// Gli appunti di una ricetta (28/12/2026) li legge e li scrive solo il titolare.
const sonda = await clientAutenticato(credenziali().titolare);
const registro = await sonda.from("applied_migrations").select("version").eq("version", "20261228000002");
await sonda.auth.signOut({ scope: "local" });
if (registro.error) throw new Error(`Non riesco a leggere il registro delle migrazioni: ${registro.error.message}`);
const APPLICATA = registro.data.length === 1;
if (!APPLICATA) console.warn("⚠️  note-e-appunti: la migrazione non è applicata qui, prove SALTATE.");

const MARCA = marchio("TEST-AUTO appunti ricetta");

describe.skipIf(!APPLICATA)("note di cucina e appunti", () => {
  let titolare;
  let staff;
  let mie;
  let ricetta;

  beforeAll(async () => {
    titolare = await clientAutenticato(credenziali().titolare);
    staff = await clientAutenticato(credenziali().staff);
    mie = righeMie(titolare);
    const r = await titolare
      .from("recipes")
      .insert({ name: MARCA, category: "primo", portions_yield: 2, conservazione: "0-4 °C" })
      .select("id")
      .single();
    if (r.error) throw r.error;
    ricetta = mie.segna("recipes", r.data.id);
    const a = await titolare.from("recipe_appunti").insert({ recipe_id: ricetta, tipo: "dubbio", testo: "troppo sale?" });
    if (a.error) throw a.error;
  });

  afterAll(async () => {
    await mie?.pulisci();
    await titolare?.auth.signOut({ scope: "local" });
    await staff?.auth.signOut({ scope: "local" });
  });

  it("lo staff legge le note di cucina, non gli appunti, e non ne scrive", async () => {
    const note = await staff.from("recipes").select("conservazione").eq("id", ricetta).single();
    expect(note.data).toEqual({ conservazione: "0-4 °C" });
    const letti = await staff.from("recipe_appunti").select("id").eq("recipe_id", ricetta);
    expect(letti.data ?? []).toEqual([]);
    const scritto = await staff.from("recipe_appunti").insert({ recipe_id: ricetta, tipo: "dubbio", testo: "io" });
    expect(scritto.error).not.toBeNull();
  });

  it("il titolare li legge", async () => {
    const r = await titolare.from("recipe_appunti").select("testo").eq("recipe_id", ricetta);
    expect(r.data).toEqual([{ testo: "troppo sale?" }]);
  });
});
