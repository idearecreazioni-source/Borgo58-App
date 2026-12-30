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

vi.mock("../../src/lib/api/appuntiRicetta", () => ({ listAppunti: vi.fn(async () => []) }));

import { MemoryRouter } from "react-router-dom";
import * as api from "../../src/lib/api/preparazioniCollegate";
import SchedaLinguette, { PreparazioniFraIngredienti } from "../../src/components/SchedaLinguette";
import {
  alberoPreparazioni,
  fattoreDaQuelloCheServe,
  raggruppaPreparazioni,
  righeDiPreparazione,
} from "../../src/lib/calcoli/preparazioni";

const fonduta = { id: "f", name: "Fonduta di groviera" };
const brodo = { id: "b", name: "Brodo di manzo" };
const piatto = { id: "piatto", name: "Risotto zuppa di cipolle", recipe_type: "piatto_finito" };

const usi = [
  { id: "1", preparazione: fonduta, quantita: 250, unita: "g", uso: "per mantecare" },
  { id: "2", preparazione: fonduta, quantita: 150, unita: "g", uso: "filo finale" },
];

beforeEach(() => {
  api.listComponenti.mockImplementation(async (id) => (id === "f" ? [{ component: brodo, quantity: 500, unit: "g" }] : []));
  api.listCollegate.mockImplementation(async (id) => (id === "piatto" ? usi : []));
});

const apri = (fattore = 1) =>
  render(
    <MemoryRouter>
      <SchedaLinguette recipe={piatto} fattore={fattore}>
        {({ righe, apri: vai }) => (righe ? <PreparazioniFraIngredienti righe={righe} onApri={vai} /> : null)}
      </SchedaLinguette>
    </MemoryRouter>
  );

describe("la scheda a linguette", () => {
  it("il piatto per primo, poi le preparazioni, anche quelle dentro un'altra, col nome intero", async () => {
    apri();
    const linguette = await screen.findAllByRole("tab");
    expect(linguette.map((l) => l.textContent)).toEqual([
      "Risotto zuppa di cipolle, piatto finito",
      "Brodo di manzo",
      "Fonduta di groviera",
    ]);
    expect(linguette[0].getAttribute("aria-selected")).toBe("true");
  });

  it("la preparazione usata due volte: una linguetta, due righe; il tocco la apre e la dose segue il moltiplicatore", async () => {
    apri(2);
    const riga = await screen.findByRole("button", { name: /500 g.*Fonduta.*per mantecare/ });
    expect(screen.getByRole("button", { name: /300 g.*Fonduta.*filo finale/ })).toBeTruthy();
    fireEvent.click(riga);
    expect(screen.getByRole("tab", { name: "Fonduta di groviera" }).getAttribute("aria-selected")).toBe("true");
    // Servono 800 g, la ricetta ne rende 1 kg.
    expect(screen.getAllByText("Dosi per 0,8 kg, quello che serve qui").length).toBeGreaterThan(0);
    expect(screen.getByText("Serve per: Risotto zuppa di cipolle")).toBeTruthy();
    expect(screen.getByText("Serve per: Fonduta di groviera")).toBeTruthy();
  });

  it("le frecce passano da una linguetta all'altra", async () => {
    apri();
    const [prima] = await screen.findAllByRole("tab");
    fireEvent.keyDown(prima, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Brodo di manzo" }).getAttribute("aria-selected")).toBe("true");
  });

  it("se non si leggono lo dice, e la ricetta resta", async () => {
    api.listComponenti.mockRejectedValue(new Error("rete"));
    apri();
    expect((await screen.findByRole("alert")).textContent).toContain("rete");
  });

  it("quantità scelta a parte: vale anche per quello che c'è dentro", () => {
    const nodi = new Map([
      ["f", { resa: { yield_quantity: 1, yield_unit: "kg" }, componenti: [{ component: brodo, quantity: 500, unit: "g" }], collegate: [] }],
      ["b", { resa: { yield_quantity: 2, yield_unit: "l" }, componenti: [], collegate: [] }],
    ]);
    const radice = { componenti: [], collegate: usi };
    const [b, f] = alberoPreparazioni({ radiceId: "piatto", radice, nodi, staccati: { f: 3 } });
    expect([f.id, f.fattore]).toEqual(["f", 3]);
    // Grammi contro litri: non si indovina, vale il moltiplicatore di chi la usa.
    expect([b.id, b.fattore, b.perQui]).toEqual(["b", 3, null]);
  });

  it("nessuna dose sparisce: unità che non si confrontano, o un uso senza quantità", () => {
    const vera = [{ component: fonduta, quantity: 400, unit: "g" }];
    const [pezzi] = righeDiPreparazione(vera, [{ preparazione: fonduta, quantita: 2, unita: "pz", uso: "per guarnire" }]);
    expect([pezzi.quanto, pezzi.nota]).toEqual(["2 pz", "in tutto 400 g"]);
    const [mista] = righeDiPreparazione(vera, [usi[0], { preparazione: fonduta, quantita: null, unita: null, uso: "filo finale" }]);
    expect([mista.quanto, mista.uso]).toEqual(["400 g", "250 g per mantecare, filo finale"]);
  });

  it("senza dose scritta nel collegamento vale quella dell'ingrediente vero", () => {
    const [riga] = righeDiPreparazione(
      [{ component: fonduta, quantity: 400, unit: "g", prep_note: "tiepida" }],
      [{ preparazione: fonduta, quantita: null, unita: null, uso: "filo finale" }],
      2
    );
    expect([riga.quanto, riga.uso, riga.nota]).toEqual(["800 g", "filo finale", "tiepida"]);
  });

  it("unità che non si confrontano: nessun calcolo indovinato", () => {
    const resa = { yield_quantity: 1, yield_unit: "kg" };
    expect(fattoreDaQuelloCheServe([{ quantita: 100, unita: "ml" }], resa)).toBeNull();
    expect(fattoreDaQuelloCheServe([{ quantita: 100, unita: "g" }], resa)).toBe(0.1);
    // L'ingrediente vero è il totale: gli usi a mano non si sommano sopra.
    const [voce] = raggruppaPreparazioni(
      [{ component: fonduta, quantity: 400, unit: "g" }],
      [{ preparazione: fonduta, quantita: 250, unita: "g", uso: "per mantecare" }]
    );
    expect(voce.dosi).toEqual([{ quantita: 400, unita: "g" }]);
    expect(voce.usi).toEqual(["250 g per mantecare", "in tutto 400 g"]);
  });

  it("la dose vera e la sua nota restano anche se il collegamento non dice niente", () => {
    const voci = raggruppaPreparazioni(
      [{ component: fonduta, quantity: 100, unit: "g", prep_note: "tiepida" }],
      [{ preparazione: fonduta, quantita: null, unita: null, uso: null }]
    );
    expect(voci).toEqual([
      { id: "f", nome: "Fonduta di groviera", usi: ["100 g"], nota: "tiepida", dosi: [{ quantita: 100, unita: "g" }] },
    ]);
  });
});
