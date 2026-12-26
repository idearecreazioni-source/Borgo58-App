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

  it("una spesa si salva con categoria, mezzo e importo all'italiana", async () => {
    await apri();
    premi("Ho speso");
    scrivi("12,50");
    premi("Spesa");
    premi("Libretto");
    premi("Salva");
    await waitFor(() => expect(finte.registra).toHaveBeenCalledTimes(1));
    expect(finte.registra.mock.calls[0][0]).toMatchObject({
      entityId: "casa",
      direction: "uscita",
      importo: 12.5,
      mezzo: "banca",
      categoria: "Spesa",
    });
  });

  it("le spese in attesa si raggiungono dai conti", async () => {
    finte.inAttesa.mockResolvedValue(2);
    await apri();
    const link = await screen.findByRole("link", { name: "Da mettere nei conti: 2" });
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

  it("uno spostamento parte come prelievo", async () => {
    await apri();
    premi("Ho spostato");
    scrivi("100");
    premi("Salva");
    await waitFor(() => expect(finte.sposta).toHaveBeenCalledTimes(1));
    expect(finte.sposta.mock.calls[0][0]).toMatchObject({ versoIlLibretto: false, importo: 100 });
  });
});
