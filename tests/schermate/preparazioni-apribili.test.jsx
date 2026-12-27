import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../src/lib/api/preparazioniCollegate", () => ({
  listComponenti: vi.fn(),
  listCollegate: vi.fn(),
  getResa: vi.fn(async () => ({ yield_quantity: 1, yield_unit: "kg" })),
}));
vi.mock("../../src/lib/api/recipeIngredients", () => ({
  listRecipeIngredientsDisplay: vi.fn(async () => [
    { recipe_ingredient_id: "a", ingredient_name: "Panna", quantity: 200, unit: "ml" },
  ]),
}));
vi.mock("../../src/lib/api/ricettaDaCollegare", () => ({
  listDaCollegare: vi.fn(async () => [{ id: "b", nome: "Castelmagno", quantita: 300, unita: "g" }]),
}));
vi.mock("../../src/lib/api/recipeSteps", () => ({
  listRecipeSteps: vi.fn(async () => [{ id: "s", description: "Scaldare la panna.", duration_min: 10 }]),
}));

import * as api from "../../src/lib/api/preparazioniCollegate";
import PreparazioniApribili from "../../src/components/PreparazioniApribili";
import { raggruppaPreparazioni } from "../../src/lib/calcoli/preparazioni";

const fonduta = { id: "f", name: "Fonduta" };

beforeEach(() => {
  api.listComponenti.mockImplementation(async (id) => (id === "piatto" ? [] : []));
  api.listCollegate.mockImplementation(async (id) =>
    id === "piatto"
      ? [
          { id: "1", preparazione: fonduta, quantita: 80, unita: "g", uso: "per mantecare" },
          { id: "2", preparazione: fonduta, quantita: null, unita: null, uso: "filo finale" },
        ]
      : []
  );
});

describe("preparazioni che si aprono nella scheda", () => {
  it("una sola voce per la preparazione usata due volte, e un tocco mostra ingredienti e passi", async () => {
    render(<PreparazioniApribili recipeId="piatto" />);
    const tasto = await screen.findByRole("button", { name: /Fonduta/ });
    expect(tasto.textContent).toContain("80 g per mantecare · filo finale");
    expect(screen.queryByText("Panna")).toBeNull();
    fireEvent.click(tasto);
    expect(await screen.findByText("Castelmagno")).toBeTruthy();
    expect(screen.getByText("Scaldare la panna.")).toBeTruthy();
    expect(screen.getByText("Resa 1 kg")).toBeTruthy();
  });

  it("la dose vera e la sua nota restano anche se il collegamento non dice niente", () => {
    const voci = raggruppaPreparazioni(
      [{ component: fonduta, quantity: 100, unit: "g", prep_note: "tiepida" }],
      [{ preparazione: fonduta, quantita: null, unita: null, uso: null }]
    );
    expect(voci).toEqual([{ id: "f", nome: "Fonduta", usi: ["100 g"], nota: "tiepida" }]);
  });
});
