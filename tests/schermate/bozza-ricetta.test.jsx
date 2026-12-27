import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// LA BOZZA DI RICETTA A SCHERMO (Fase 1A, 06/10/2026).
//
// Cosa si guarda: che i buchi si vedano PRIMA della conferma, che «crea la
// ricetta» resti spenta finché ce ne sono, e che il doppio tocco mandi UN
// gesto solo — e lo stesso gesto se si riprova dopo un errore.
// ⚠️ Il database qui è finto: cosa fa davvero la promozione lo prova la
//    verifica delle migrazioni 20261006000001 e 20261025000020.

const api = vi.hoisted(() => ({
  getBozzaRicetta: vi.fn(),
  promuoviBozza: vi.fn(),
  aggiornaIngredienteBozza: vi.fn(),
}));

vi.mock("../../src/lib/api/bozzeRicetta", () => ({
  getBozzaRicetta: api.getBozzaRicetta,
  promuoviBozza: api.promuoviBozza,
  aggiornaBozza: vi.fn(),
  aggiornaIngredienteBozza: api.aggiornaIngredienteBozza,
  aggiornaPassaggioBozza: vi.fn(),
  aggiungiIngredienteBozza: vi.fn(),
  aggiungiPassaggioBozza: vi.fn(),
  cambiaStatoBozza: vi.fn(),
  eliminaBozza: vi.fn(),
  togliIngredienteBozza: vi.fn(),
  togliPassaggioBozza: vi.fn(),
}));
vi.mock("../../src/lib/api/ingredients", () => ({
  listIngredients: vi.fn().mockResolvedValue([{ id: "i1", name: "Guanciale", unit: "g" }]),
}));
vi.mock("../../src/lib/unita", () => ({
  useUnita: () => [{ value: "g", label: "grammi" }],
}));

import BozzaDetail from "../../src/pages/ricettario/BozzaDetail";

const BOZZA = {
  id: "b1",
  titolo: "Amatriciana",
  origine_tipo: "manuale",
  origine_riferimento: null,
  sunto: null,
  categoria: "primo",
  porzioni: 4,
  buchi_dichiarati: [],
  stato: "in_revisione",
  promossa_il: null,
  ricetta_id: null,
};
const RIGA = { id: "r1", posizione: 1, nome: "guanciale", ingredient_id: "i1", quantita: 200, unita: "g" };
const PASSO = { id: "p1", posizione: 1, fase: "cottura", descrizione: "rosolare" };

const completa = () => ({ bozza: { ...BOZZA }, ingredienti: [{ ...RIGA }], passaggi: [{ ...PASSO }] });

const mostra = () =>
  render(
    <MemoryRouter initialEntries={["/ricettario/bozze/b1"]}>
      <Routes>
        <Route path="/ricettario/bozze/:id" element={<BozzaDetail />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  api.getBozzaRicetta.mockReset();
  api.promuoviBozza.mockReset();
});

describe("i buchi si vedono prima della conferma", () => {
  it("🔴 elenca cosa manca, e «Crea la ricetta» resta spenta", async () => {
    api.getBozzaRicetta.mockResolvedValue({
      bozza: { ...BOZZA, porzioni: null },
      ingredienti: [{ ...RIGA, id: "r2", nome: "pecorino", ingredient_id: null, quantita: null, unita: "cucchiaio" }],
      passaggi: [{ ...PASSO, fase: null }],
    });
    mostra();

    // 🔴 Il ricettario virtuale (10/10/2026): l'elenco non si impone, si chiede.
    expect(await screen.findByText(/È salvata fra le bozze così com'è/)).toBeTruthy();
    expect(screen.queryByText(/Cosa manca per diventare una ricetta/)).toBeNull();
    expect(screen.queryByText("Ingrediente dell'anagrafica")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mettila nel Ricettario" }));

    // 🔴 25/10/2026: un ingrediente NON collegato non è più un buco — entra
    //    fra quelli da collegare. Restano le porzioni e la fase.
    expect(await screen.findByText(/Cosa manca per diventare una ricetta \(2\)/)).toBeTruthy();
    expect(screen.getByText("mancano le porzioni")).toBeTruthy();
    expect(screen.queryByText(/non collegato a un ingrediente/)).toBeNull();
    expect(screen.queryByText("«pecorino»: quantita' mancante")).toBeNull();
    expect(screen.getByText("passaggio 1: manca la fase")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crea la ricetta" }).disabled).toBe(true);
    // ⚠️ L'unità che non conosce non sparisce: resta scelta, e dichiarata.
    expect(screen.getByText("«cucchiaio» — non compresa")).toBeTruthy();
  });

  it("🔴 una bozza coi soli ingredienti NON collegati può diventare ricetta (25/10/2026)", async () => {
    api.getBozzaRicetta.mockResolvedValue({
      bozza: { ...BOZZA },
      ingredienti: [{ ...RIGA, ingredient_id: null, quantita: null, unita: null }],
      passaggi: [{ ...PASSO }],
    });
    mostra();
    fireEvent.click(await screen.findByRole("button", { name: "Mettila nel Ricettario" }));
    expect(await screen.findByText("Può diventare una ricetta.")).toBeTruthy();
    // 26/12: la quantità mancante si vede, col nome, anche se non blocca.
    expect(screen.getByText(/Quantità da completare dopo:/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crea la ricetta" }).disabled).toBe(false);
  });

  it("una bozza senza buchi lo dice, e si può confermare", async () => {
    api.getBozzaRicetta.mockResolvedValue(completa());
    mostra();
    expect(await screen.findByText("Non manca niente: può diventare una ricetta.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crea la ricetta" }).disabled).toBe(false);
  });
});

describe("il ricettario virtuale e le proposte dell'assistente (10/10/2026)", () => {
  it("le proposte si dichiarano, e «Visto» le toglie", async () => {
    api.getBozzaRicetta.mockResolvedValue({
      bozza: { ...BOZZA, proposte_assistente: ["la categoria", "le fasi dei passaggi"] },
      ingredienti: [{ ...RIGA, ingredient_id: null, nota: "per decorare" }],
      passaggi: [{ ...PASSO }],
    });
    const { aggiornaBozza } = await import("../../src/lib/api/bozzeRicetta");
    mostra();
    expect(await screen.findByText(/Proposte dall'assistente: la categoria, le fasi dei passaggi/)).toBeTruthy();
    // La nota si legge anche senza il collegamento al magazzino.
    expect(screen.getByText("per decorare")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Visto" }));
    await waitFor(() => expect(aggiornaBozza).toHaveBeenCalledWith("b1", { proposte_assistente: [] }));
  });

  it("una bozza già collegata al magazzino mostra subito la parte della cucina", async () => {
    api.getBozzaRicetta.mockResolvedValue(completa());
    mostra();
    expect(await screen.findByText("Non manca niente: può diventare una ricetta.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mettila nel Ricettario" })).toBeNull();
  });
});

describe("una schermata sola: si legge e si corregge in posto (11/10/2026)", () => {
  it("«Modifica» trasforma i dati nei loro campi, senza un secondo modulo", async () => {
    api.getBozzaRicetta.mockResolvedValue({
      bozza: { ...BOZZA },
      ingredienti: [{ ...RIGA, ingredient_id: null }],
      passaggi: [{ ...PASSO }],
    });
    const { aggiornaPassaggioBozza, togliIngredienteBozza } = await import("../../src/lib/api/bozzeRicetta");
    mostra();

    // In lettura: la ricetta, nessun campo.
    expect(await screen.findByRole("heading", { name: "Amatriciana" })).toBeTruthy();
    expect(screen.queryByLabelText("Titolo")).toBeNull();
    expect(screen.queryByRole("button", { name: "+ Ingrediente" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
    expect(screen.getByLabelText("Titolo").value).toBe("Amatriciana");
    expect(screen.getByLabelText("Quantità di guanciale").value).toBe("200");
    expect(screen.getByLabelText("Passaggio 1").value).toBe("rosolare");
    // Il magazzino non c'entra nel ricettario virtuale.
    expect(screen.queryByLabelText("Prodotto del magazzino per guanciale")).toBeNull();
    // Il vecchio modulo non c'è più.
    expect(screen.queryByText("Ingredienti proposti")).toBeNull();

    fireEvent.change(screen.getByLabelText("Fase del passaggio 1"), { target: { value: "finitura" } });
    await waitFor(() => expect(aggiornaPassaggioBozza).toHaveBeenCalledWith("p1", { fase: "finitura" }));

    togliIngredienteBozza.mockResolvedValue();
    fireEvent.click(screen.getByRole("button", { name: "Togli guanciale" }));
    await waitFor(() => expect(togliIngredienteBozza).toHaveBeenCalledWith("r1"));
    await waitFor(() => expect(screen.queryByLabelText("Quantità di guanciale")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Fine modifiche" }));
    expect(screen.queryByLabelText("Titolo")).toBeNull();
  });

  it("la nota dell'ingrediente si scrive, e il sunto va a capo (27/12/2026)", async () => {
    api.getBozzaRicetta.mockResolvedValue({
      ...completa(),
      bozza: { ...BOZZA, sunto: "Primo.\nSecondo." },
      ingredienti: [{ ...RIGA, ingredient_id: null }],
    });
    api.aggiornaIngredienteBozza.mockResolvedValue({});
    mostra();
    expect((await screen.findByText(/Primo\./)).className).toContain("whitespace-pre-line");
    fireEvent.click(screen.getByRole("button", { name: "Modifica" }));
    const nota = screen.getByRole("textbox", { name: "Nota di guanciale" });
    fireEvent.change(nota, { target: { value: "a dadini" } });
    fireEvent.blur(nota);
    await waitFor(() => expect(api.aggiornaIngredienteBozza).toHaveBeenCalledWith("r1", { nota: "a dadini" }));
  });

  it("🔴 correggendo la nota il «q.b.» nascosto resta", async () => {
    api.getBozzaRicetta.mockResolvedValue({
      ...completa(),
      ingredienti: [{ ...RIGA, quantita: null, unita: null, nota: "q.b. · per la gelatina" }],
    });
    api.aggiornaIngredienteBozza.mockResolvedValue({});
    mostra();
    const nota = await screen.findByRole("textbox", { name: "Nota di guanciale" });
    expect(nota.value).toBe("per la gelatina");
    fireEvent.change(nota, { target: { value: "per la finitura" } });
    fireEvent.blur(nota);
    await waitFor(() =>
      expect(api.aggiornaIngredienteBozza).toHaveBeenCalledWith("r1", { nota: "q.b. · per la finitura" })
    );
  });

  it("in cucina ogni ingrediente offre il collegamento al magazzino", async () => {
    api.getBozzaRicetta.mockResolvedValue(completa());
    mostra();
    expect((await screen.findByLabelText("Prodotto del magazzino per guanciale")).value).toBe("i1");
  });
});

describe("la conferma è esplicita, e il doppio tocco non duplica", () => {
  it("🔴 due tocchi di fila mandano UNA richiesta", async () => {
    api.getBozzaRicetta.mockResolvedValue(completa());
    let rispondi;
    api.promuoviBozza.mockImplementation(() => new Promise((r) => (rispondi = r)));
    mostra();

    fireEvent.click(await screen.findByRole("button", { name: "Crea la ricetta" }));
    expect(screen.getByText(/Stai per creare nel Ricettario la ricetta «Amatriciana»/)).toBeTruthy();
    const si = screen.getByRole("button", { name: "Sì, crea la ricetta" });
    fireEvent.click(si);
    fireEvent.click(si);
    expect(api.promuoviBozza).toHaveBeenCalledTimes(1);
    expect(api.promuoviBozza.mock.calls[0][0]).toBe("b1");
    expect(api.promuoviBozza.mock.calls[0][1]).toBe("ricetta");
    rispondi({ esito: "ricetta", ricetta_id: "rec1", gia_fatto: false });
    await waitFor(() => expect(api.getBozzaRicetta).toHaveBeenCalledTimes(2));
  });

  it("🔴 riprovando dopo un errore si manda LO STESSO gesto", async () => {
    api.getBozzaRicetta.mockResolvedValue(completa());
    api.promuoviBozza
      .mockRejectedValueOnce(new Error("rete caduta"))
      .mockResolvedValueOnce({ esito: "ricetta", ricetta_id: "rec1", gia_fatto: true });
    mostra();

    fireEvent.click(await screen.findByRole("button", { name: "Crea la ricetta" }));
    fireEvent.click(screen.getByRole("button", { name: "Sì, crea la ricetta" }));
    expect(await screen.findByText("rete caduta")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sì, crea la ricetta" }));
    await waitFor(() => expect(api.promuoviBozza).toHaveBeenCalledTimes(2));
    const [primo, secondo] = api.promuoviBozza.mock.calls;
    expect(primo[2]).toBeTruthy();
    expect(secondo[2]).toBe(primo[2]);
  });

  it("l'ispirazione si sceglie a parte, e non tocca il Ricettario", async () => {
    api.getBozzaRicetta.mockResolvedValue(completa());
    api.promuoviBozza.mockResolvedValue({ esito: "ispirazione", ricetta_id: null, gia_fatto: false });
    mostra();

    fireEvent.click(await screen.findByRole("button", { name: "Tienila come ispirazione" }));
    expect(screen.getByText(/nel Ricettario non cambia niente/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sì, salvala come ispirazione" }));
    await waitFor(() => expect(api.promuoviBozza).toHaveBeenCalledTimes(1));
    expect(api.promuoviBozza.mock.calls[0][1]).toBe("ispirazione");
  });

  it("una bozza già diventata ricetta non offre più nessuna conferma", async () => {
    const d = completa();
    d.bozza.promossa_il = "2026-10-06T10:00:00Z";
    d.bozza.ricetta_id = "rec1";
    api.getBozzaRicetta.mockResolvedValue(d);
    mostra();

    expect(await screen.findByText(/È diventata ricetta il/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Crea la ricetta" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tienila come ispirazione" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Elimina la bozza" })).toBeNull();
  });

  it("una bozza scartata non si conferma: si riapre prima", async () => {
    const d = completa();
    d.bozza.stato = "scartata";
    api.getBozzaRicetta.mockResolvedValue(d);
    mostra();

    expect(await screen.findByRole("button", { name: "Riapri la bozza" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Crea la ricetta" })).toBeNull();
  });
});
