import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const finte = vi.hoisted(() => ({ lista: vi.fn(), registra: vi.fn(), sposta: vi.fn(), inAttesa: vi.fn() }));
vi.mock("../../src/lib/api/speseDaCollocare", () => ({ contaSpeseDaCollocare: finte.inAttesa }));
vi.mock("../../src/lib/api/entities", () => ({ getEntities: async () => ({ srls: { id: "casa" } }) }));
vi.mock("../../src/lib/api/contiDiCasa", () => ({
  listMovimentiDiCasa: finte.lista,
  registraDiCasa: finte.registra,
  sposta: finte.sposta,
  correggiDiCasa: vi.fn(),
  cancellaDiCasa: vi.fn(),
}));

import ContiDiCasa from "../../src/pages/casa/ContiDiCasa";

const apri = async () => {
  render(
    <MemoryRouter>
      <ContiDiCasa />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Conti di casa" });
};
const premi = (nome) => fireEvent.click(screen.getByRole("button", { name: nome }));
const scrivi = (importo) => fireEvent.change(screen.getByLabelText("Importo €"), { target: { value: importo } });

describe("Conti di casa", () => {
  beforeEach(() => {
    finte.lista.mockResolvedValue([]);
    finte.registra.mockResolvedValue({});
    finte.inAttesa.mockResolvedValue(0);
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("una spesa si salva in contanti, con categoria e importo all'italiana", async () => {
    await apri();
    premi("Ho speso");
    scrivi("12,50");
    premi("Spesa");
    premi("Salva");
    await waitFor(() => expect(finte.registra).toHaveBeenCalledTimes(1));
    expect(finte.registra.mock.calls[0][0]).toMatchObject({
      entityId: "casa",
      direction: "uscita",
      importo: 12.5,
      mezzo: "cassa",
      categoria: "Spesa",
    });
  });

  it("le spese in attesa si raggiungono dai conti", async () => {
    finte.inAttesa.mockResolvedValue(2);
    await apri();
    const link = await screen.findByRole("link", { name: "Scontrini da registrare: 2" });
    expect(link.getAttribute("href")).toBe("/cassa/da-collocare");
  });

  it("senza categoria non salva e lo dice", async () => {
    await apri();
    premi("Ho speso");
    scrivi("5");
    premi("Salva");
    expect((await screen.findByRole("alert")).textContent).toContain("Scegli per cosa");
    expect(finte.registra).not.toHaveBeenCalled();
  });

  it("«Ho prelevato» sposta dal libretto ai contanti", async () => {
    await apri();
    premi("Ho prelevato");
    scrivi("100");
    premi("Salva");
    await waitFor(() => expect(finte.sposta).toHaveBeenCalledTimes(1));
    expect(finte.sposta.mock.calls[0][0]).toMatchObject({ versoIlLibretto: false, importo: 100 });
  });

  it("la pensione propone l'ultimo importo ed entra sul libretto", async () => {
    finte.lista.mockResolvedValue([
      { id: "p", movement_date: "2026-01-01", direction: "entrata", amount: 900.5, mezzo: "banca", causale: { label: "Pensione" } },
    ]);
    await apri();
    premi("È arrivata la pensione");
    expect(screen.getByLabelText("Importo €").value).toBe("900,5");
    premi("Salva");
    await waitFor(() => expect(finte.registra).toHaveBeenCalledTimes(1));
    expect(finte.registra.mock.calls[0][0]).toMatchObject({ direction: "entrata", mezzo: "banca", categoria: "Pensione", importo: 900.5 });
  });
});
