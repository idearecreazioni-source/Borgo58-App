import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Il filtro «senza …» mostra anche le ricette con allergeni solo proposti
// (scelta di Alessio, 26/12), ma le segna «allergeni da confermare».

vi.mock("../../src/lib/supabase", () => ({ supabase: { from: vi.fn() }, supabasePubblico: {} }));
vi.mock("../../src/context/AuthContext", () => ({ useAuth: () => ({ isTitolare: true }) }));
vi.mock("../../src/lib/api/recipes", () => ({
  listRecipes: () =>
    Promise.resolve([
      { id: "a", name: "Polpette", recipe_type: "piatto_finito", allergeni_archivio: ["latte"], allergeni_archivio_origine: "proposti" },
      { id: "b", name: "Insalata", recipe_type: "piatto_finito", allergeni_archivio: [], allergeni_archivio_origine: "confermati" },
    ]),
  listAllRecipeCosts: () => Promise.resolve([]),
  listAllRecipeAllergens: () =>
    Promise.resolve([
      { recipe_id: "a", allergens: ["latte"], allergeni_da_verificare: true },
      { recipe_id: "b", allergens: [], allergeni_da_verificare: false },
    ]),
  listRicetteDaCollegare: () => Promise.resolve([{ recipe_id: "a" }, { recipe_id: "b" }]),
  tagDellArchivio: () => Promise.resolve([]),
  duplicaRicetta: vi.fn(),
  createRecipe: vi.fn(),
  listRicetteConBuchiDentro: () => Promise.resolve([]),
}));
vi.mock("../../src/lib/api/menus", () => ({ listRicetteIncomplete: () => Promise.resolve(new Set()) }));

import RicetteList from "../../src/pages/ricettario/RicetteList";

describe("il filtro «senza …»", () => {
  it("segna le ricette non confermate, e solo quelle", async () => {
    render(
      <MemoryRouter>
        <RicetteList />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getAllByText("Polpette").length).toBeGreaterThan(0));
    expect(screen.queryByText("allergeni da confermare")).toBeNull();

    const scelta = [...document.querySelectorAll("select")].find((x) => x.querySelector('option[value="glutine"]'));
    fireEvent.change(scelta, { target: { value: "glutine" } });

    expect(screen.getAllByText("Insalata").length).toBeGreaterThan(0);
    // una per la vista telefono e una per la tabella
    expect(screen.getAllByText("allergeni da confermare")).toHaveLength(2);
  });
});
