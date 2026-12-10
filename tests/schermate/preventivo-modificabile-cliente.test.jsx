import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const finte = vi.hoisted(() => ({
  get: vi.fn(),
  prezzo: vi.fn(),
  fabbisogno: vi.fn(),
  ricette: vi.fn(),
  salva: vi.fn(),
  versione: vi.fn(),
}));

vi.mock("../../src/lib/api/preventivi", () => ({
  accettaPreventivo: vi.fn(),
  fabbisognoPreventivo: (...argomenti) => finte.fabbisogno(...argomenti),
  getPreventivo: (...argomenti) => finte.get(...argomenti),
  inviaPreventivoPerEmail: vi.fn(),
  nuovaVersionePreventivo: (...argomenti) => finte.versione(...argomenti),
  prezzoPreventivo: (...argomenti) => finte.prezzo(...argomenti),
  promemoriaCaparra: vi.fn(),
  registraFoglioPreventivo: vi.fn(),
  salvaPreventivo: (...argomenti) => finte.salva(...argomenti),
}));

vi.mock("../../src/lib/api/recipes", () => ({ listRecipes: (...argomenti) => finte.ricette(...argomenti) }));
vi.mock("../../src/lib/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

const { default: PreventivoDetail } = await import("../../src/pages/calendario/PreventivoDetail");

const PREVENTIVO = {
  id: "p-1",
  entity_id: "borgo",
  cliente_nome: "Cliente finto",
  cliente_telefono: "3330000000",
  cliente_email: "cliente@example.test",
  data_evento: "2026-12-20",
  ora_evento: "20:00",
  persone: 10,
  stato: "bozza",
  prezzo_a_persona_scavalcato: null,
  note: null,
  righe: [
    { id: "cibo-1", posizione: 1, natura: "cibo", recipe_id: "r-1", porzioni_per_persona: 1, recipe: { name: "Pasta finta" } },
    { id: "extra-1", posizione: 2, natura: "extra", descrizione: "Fiori", quantita: 1, prezzo: 20 },
  ],
};

function apri(preventivo = PREVENTIVO) {
  finte.get.mockResolvedValue(preventivo);
  return render(
    <MemoryRouter initialEntries={["/calendario-eventi/preventivi/p-1"]}>
      <Routes><Route path="/calendario-eventi/preventivi/:id" element={<PreventivoDetail />} /></Routes>
    </MemoryRouter>
  );
}

function attesa() {
  return screen.findByText("Il menu concordato");
}

beforeEach(() => {
  vi.clearAllMocks();
  finte.prezzo.mockResolvedValue({ prezzo_a_persona: 40, costo_cibo: 1234.56, costo_cibo_a_persona: 77.77, avvertenza: "food cost riservato", margine: 80 });
  finte.fabbisogno.mockResolvedValue([{ nome: "Ingrediente riservato", costo: 1234.56 }]);
  finte.ricette.mockResolvedValue([
    { id: "r-1", name: "Pasta finta", recipe_type: "piatto_finito", pronta_per_carta: true },
    { id: "r-2", name: "Finger finto", recipe_type: "piatto_finito", pronta_per_carta: true },
  ]);
  finte.salva.mockResolvedValue({});
  finte.versione.mockResolvedValue("p-2");
});

describe("preventivo modificabile davanti al cliente", () => {
  it("non passa alla vista cliente l'oggetto completo del prezzo né il fabbisogno, e non li disegna", async () => {
    apri();
    await attesa();
    const testo = document.body.textContent.toLowerCase();
    expect(testo).not.toMatch(/1234\.56|77\.77|food cost|costo|margine|ingrediente riservato/);
    for (const elemento of document.querySelectorAll("[aria-label], [title], [placeholder]")) {
      expect(`${elemento.getAttribute("aria-label") ?? ""} ${elemento.getAttribute("title") ?? ""} ${elemento.getAttribute("placeholder") ?? ""}`.toLowerCase()).not.toMatch(/food cost|costo|margine/);
    }
    const sorgente = readFileSync("src/pages/calendario/PreventivoDetail.jsx", "utf8");
    const chiamata = sorgente.slice(sorgente.indexOf("<VistaCliente"), sorgente.indexOf("/>", sorgente.indexOf("<VistaCliente")));
    expect(chiamata).not.toMatch(/\bprezzo=/);
    expect(chiamata).not.toMatch(/\bfabbisogno=/);
  });

  it("aggiunge un piatto della carta e lo salva una sola volta", async () => {
    apri();
    await attesa();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "r-2" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Aggiungi" })[0]);
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(1));
    expect(finte.salva.mock.calls[0][0].righe).toEqual(expect.arrayContaining([
      expect.objectContaining({ natura: "cibo", recipe_id: "r-2", porzioni_per_persona: 1 }),
    ]));
  });

  it("salva mezza porzione, mentre zero rimette il valore di prima", async () => {
    apri();
    await attesa();
    const porzioni = screen.getByDisplayValue("1");
    fireEvent.change(porzioni, { target: { value: "0.5" } });
    fireEvent.blur(porzioni);
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(1));
    expect(finte.salva.mock.calls[0][0].righe).toEqual(expect.arrayContaining([
      expect.objectContaining({ recipe_id: "r-1", porzioni_per_persona: 0.5 }),
    ]));
    fireEvent.change(porzioni, { target: { value: "0" } });
    fireEvent.blur(porzioni);
    // zero non si salva: il campo torna com'era
    await new Promise((r) => setTimeout(r, 30));
    expect(finte.salva).toHaveBeenCalledTimes(1);
    expect(porzioni.value).toBe("1");
  });

  it("toglie un piatto e aggiunge una voce in più senza ricetta", async () => {
    apri();
    await attesa();
    fireEvent.click(screen.getAllByRole("button", { name: "Togli" })[0]);
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(1));
    expect(finte.salva.mock.calls[0][0].righe).not.toEqual(expect.arrayContaining([expect.objectContaining({ recipe_id: "r-1" })]));

    fireEvent.change(screen.getByPlaceholderText("Cosa"), { target: { value: "Musica" } });
    fireEvent.change(screen.getByPlaceholderText("€"), { target: { value: "35" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Aggiungi" })[1]);
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(2));
    expect(finte.salva.mock.calls[1][0].righe).toEqual(expect.arrayContaining([
      expect.objectContaining({ natura: "extra", descrizione: "Musica", quantita: 1, prezzo: 35 }),
    ]));
    expect(finte.salva.mock.calls[1][0].righe.find((r) => r.descrizione === "Musica").recipe_id).toBeUndefined();
  });

  it("ferma tutti i controlli durante il salvataggio e mostra l'errore se fallisce", async () => {
    let chiudi;
    finte.salva.mockImplementationOnce(() => new Promise((risolvi) => { chiudi = risolvi; }));
    apri();
    await attesa();
    fireEvent.click(screen.getAllByRole("button", { name: "Togli" })[0]);
    await waitFor(() => expect(screen.getByRole("combobox").disabled).toBe(true));
    expect(screen.getAllByRole("button", { name: "Togli" }).every((b) => b.disabled)).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Togli" })[0]);
    expect(finte.salva).toHaveBeenCalledTimes(1);
    chiudi({});
    await waitFor(() => expect(screen.getByRole("combobox").disabled).toBe(false));

    finte.salva.mockRejectedValueOnce(new Error("rete assente"));
    fireEvent.click(screen.getAllByRole("button", { name: "Togli" })[0]);
    expect(await screen.findByText("rete assente")).toBeTruthy();
    expect(screen.getByRole("combobox").disabled).toBe(false);
  });

  it("avvisa del prezzo scritto a mano e del preventivo accettato senza bloccare le modifiche", async () => {
    apri({ ...PREVENTIVO, stato: "accettato", prezzo_a_persona_scavalcato: 40 });
    await attesa();
    expect(screen.getByText(/già stato accettato/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fai una versione nuova" })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Togli" })[0]);
    await waitFor(() => expect(screen.getByText(/Vuoi tornare al prezzo calcolato/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Torna al prezzo calcolato" }));
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(2));
    expect(finte.salva.mock.calls[1][0].testata.prezzo_a_persona_scavalcato).toBeNull();
  });

  it("🔴 alla vista cliente il preventivo arriva senza i numeri di costo che la tabella porta con sé", () => {
    const sorgente = readFileSync("src/pages/calendario/PreventivoDetail.jsx", "utf8");
    expect(sorgente).toContain("<VistaCliente\n            prev={senzaCosti(prev)}");
    const funzione = sorgente.slice(sorgente.indexOf("function senzaCosti"), sorgente.indexOf("function VistaCliente"));
    expect(funzione).toContain("costo|food_cost|margine");
  });

  it("uscire da un campo senza cambiarlo non salva e non fa comparire l'avviso del prezzo a mano", async () => {
    apri({ ...PREVENTIVO, prezzo_a_persona_scavalcato: 40 });
    await attesa();
    fireEvent.blur(screen.getByDisplayValue("1"));
    fireEvent.blur(screen.getByDisplayValue("Fiori"));
    fireEvent.blur(screen.getByDisplayValue("20"));
    await new Promise((r) => setTimeout(r, 30));
    expect(finte.salva).not.toHaveBeenCalled();
    expect(screen.queryByText(/Vuoi tornare al prezzo calcolato/)).toBeNull();
  });

  it("la pagina del preventivo vive solo dietro il titolare", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain('path="/calendario-eventi/preventivi/:id" element={<RequireTitolare><PreventivoDetail /></RequireTitolare>}');
  });

  it("senza prezzo scritto a mano o con il preventivo in bozza gli avvisi non ci sono, anche dopo una modifica", async () => {
    apri({ ...PREVENTIVO, stato: "bozza", prezzo_a_persona_scavalcato: null });
    await attesa();
    fireEvent.click(screen.getAllByRole("button", { name: "Togli" })[0]);
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText(/già stato accettato/)).toBeNull();
    expect(screen.queryByText(/Vuoi tornare al prezzo calcolato/)).toBeNull();
  });

  it("una quantità negativa non si salva, e le altre righe restano com'erano quando se ne cambia una", async () => {
    apri();
    await attesa();
    const porzioni = screen.getByDisplayValue("1");
    fireEvent.change(porzioni, { target: { value: "-2" } });
    fireEvent.blur(porzioni);
    await new Promise((r) => setTimeout(r, 30));
    expect(finte.salva).not.toHaveBeenCalled();
    fireEvent.change(porzioni, { target: { value: "0.5" } });
    fireEvent.blur(porzioni);
    await waitFor(() => expect(finte.salva).toHaveBeenCalledTimes(1));
    const righe = finte.salva.mock.calls[0][0].righe;
    expect(righe).toHaveLength(2);
    expect(righe.find((r) => r.descrizione === "Fiori")).toMatchObject({ natura: "extra", quantita: 1, prezzo: 20 });
  });

  it("il pulsante «In più» resta fermo con nome o prezzo vuoti", async () => {
    apri();
    await attesa();
    const aggiungi = screen.getAllByRole("button", { name: "Aggiungi" })[1];
    expect(aggiungi.disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText("Cosa"), { target: { value: "Musica" } });
    expect(aggiungi.disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText("€"), { target: { value: "35" } });
    expect(aggiungi.disabled).toBe(false);
  });

  it("se la versione nuova non si crea l'errore si vede", async () => {
    finte.versione.mockRejectedValueOnce(new Error("versione non creata"));
    apri({ ...PREVENTIVO, stato: "accettato" });
    await attesa();
    fireEvent.click(screen.getByRole("button", { name: "Fai una versione nuova" }));
    expect(await screen.findByText("versione non creata")).toBeTruthy();
  });

  it("si apre sempre sulla vista del cliente", async () => {
    apri();
    await attesa();
    expect(screen.getByText("Il menu concordato")).toBeTruthy();
    expect(screen.queryByText("Quanto mi costa")).toBeNull();
  });

  it("nasconde controlli e avvisi dalla stampa", async () => {
    apri({ ...PREVENTIVO, stato: "accettato" });
    await attesa();
    const menu = screen.getByText("Il menu concordato").parentElement;
    for (const controllo of within(menu).queryAllByRole("button").concat([...menu.querySelectorAll("select, input")])) {
      expect(controllo.closest(".print\\:hidden")).toBeTruthy();
    }
  });
});
