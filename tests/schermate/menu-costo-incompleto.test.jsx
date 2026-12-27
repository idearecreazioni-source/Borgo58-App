import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// UN PIATTO SENZA MAGAZZINO IN UN MENU IN PREPARAZIONE (27/12/2026): entra, ma
// il suo costo parziale non deve finire nelle medie né passare per vero.

const voce = (id, nome, costo, pct) => ({
  id: `v${id}`,
  recipe_id: id,
  category: "primo",
  selling_price: 20,
  recipe: { id, name: nome, seasonality: [] },
  economics: { food_cost_portion: costo, food_cost_pct: pct, gross_margin: 20 - costo },
});

vi.mock("../../src/lib/api/menus", () => ({
  getMenu: () => Promise.resolve({ id: "m1", name: "Apertura", is_active: false }),
  listMenuItemsFull: () => Promise.resolve([voce("r1", "Tagliolini", 4, 20), voce("r2", "Risotto", 1, 5)]),
  listRicetteIncomplete: () => Promise.resolve(new Set(["r2"])),
  listIngredientiDelMenu: () => Promise.resolve([]),
  simulaPrezzoIngrediente: () => Promise.resolve([]),
  addMenuItem: vi.fn(),
  removeMenuItem: vi.fn(),
  setActiveMenu: vi.fn(),
  updateMenuItemPrice: vi.fn(),
}));
vi.mock("../../src/lib/api/recipes", () => ({
  listRecipes: () => Promise.resolve([]),
  listAllRecipeCosts: () => Promise.resolve([]),
}));

import MenuDetail from "../../src/pages/ricettario/MenuDetail";

describe("il menu in preparazione con un piatto incompleto", () => {
  it("🔴 lo dichiara, e non lo conta nella media", async () => {
    render(
      <MemoryRouter initialEntries={["/ricettario/menu/m1"]}>
        <Routes>
          <Route path="/ricettario/menu/:id" element={<MenuDetail />} />
        </Routes>
      </MemoryRouter>
    );
    const avviso = (await screen.findByText(/Costo incompleto/)).closest("p");
    expect(avviso.textContent).toMatch(/Risotto/);
    expect(avviso.textContent).not.toMatch(/Tagliolini/);
    // La media è quella dei soli Tagliolini.
    expect(screen.getByText("media 20.0%")).toBeTruthy();
    expect(screen.getAllByText("incompleto").length).toBeGreaterThan(0);
  });
});
