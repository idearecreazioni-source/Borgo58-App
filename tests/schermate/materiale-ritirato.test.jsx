import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DaSistemare from "../../src/pages/assistente/DaSistemare";
import { listDaSistemare, listDaSistemareChiuse } from "../../src/lib/api/daSistemare";
import { collegaMateriali, listFatturePerMateriali, listMateriali, listVociDelPiano, registraMateriale } from "../../src/lib/api/materiali";

vi.mock("../../src/lib/api/daSistemare", () => ({
  annotaDaSistemare: vi.fn(),
  eliminaDaSistemare: vi.fn(),
  listDaSistemare: vi.fn(),
  listDaSistemareChiuse: vi.fn(),
  segnaDaSistemare: vi.fn(),
  urlFotoDaSistemare: vi.fn(),
}));
vi.mock("../../src/lib/api/materiali", () => ({
  listMateriali: vi.fn(),
  listFatturePerMateriali: vi.fn(() => Promise.resolve([])),
  collegaMateriali: vi.fn(),
  listVociDelPiano: vi.fn(),
  registraMateriale: vi.fn(),
  togliMateriale: vi.fn(),
}));

const voce = { id: "v1", testo: "cemento dall'impresa", foto_path: null, creata_il: "2026-12-25T10:00:00Z" };

describe("materiale ritirato", () => {
  beforeEach(() => {
    vi.mocked(listDaSistemare).mockReset().mockResolvedValue([voce]);
    vi.mocked(listDaSistemareChiuse).mockReset().mockResolvedValue([]);
    vi.mocked(listMateriali).mockReset().mockResolvedValue([]);
    vi.mocked(listVociDelPiano)
      .mockReset()
      .mockResolvedValue([{ id: "p1", gruppo: "C", descrizione: "Lavori edili", importo_ivato: 4000 }]);
    vi.mocked(registraMateriale).mockReset().mockResolvedValue();
  });

  const apri = async () => {
    render(<DaSistemare />, { wrapper: MemoryRouter });
    const bottone = await screen.findByRole("button", { name: /^È materiale ritirato:/ });
    await waitFor(() => expect(bottone.disabled).toBe(false));
    fireEvent.click(bottone);
  };

  it("dice che non è pagato e segna valore e voce", async () => {
    await apri();
    expect(screen.getByText("Non è pagato:")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Valore in euro/), { target: { value: "120,50" } });
    fireEvent.change(screen.getByLabelText(/Voce del piano/), { target: { value: "p1" } });
    fireEvent.click(screen.getByRole("button", { name: "Segna il materiale" }));
    await waitFor(() =>
      expect(registraMateriale).toHaveBeenCalledWith(
        expect.objectContaining({ promemoriaId: "v1", importo: 120.5, voceId: "p1", descrizione: "cemento dall'impresa" })
      )
    );
  });

  it("un valore che non si capisce non parte", async () => {
    await apri();
    fireEvent.change(screen.getByLabelText(/Valore in euro/), { target: { value: "circa cento" } });
    fireEvent.click(screen.getByRole("button", { name: "Segna il materiale" }));
    expect(screen.getByRole("alert").textContent).toMatch(/non si capisce/);
    expect(registraMateriale).not.toHaveBeenCalled();
  });

  const riga = { id: "m1", da_sistemare_id: "v1", data: "2026-12-25", descrizione: "cemento", importo_ivato: 300, piano_voce_id: "p1" };
  const fattura = { id: "f1", invoice_number: "7", invoice_date: "2027-03-01", amount: 500, suppliers: { name: "ZZ Impresa" } };

  it("il materiale scelto si collega alla fattura", async () => {
    vi.mocked(listMateriali).mockResolvedValue([riga]);
    vi.mocked(listFatturePerMateriali).mockResolvedValue([fattura]);
    render(<DaSistemare />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.change(screen.getByLabelText("Fattura finale che li comprende"), { target: { value: "f1" } });
    fireEvent.click(screen.getByRole("button", { name: "Collega alla fattura" }));
    await waitFor(() => expect(collegaMateriali).toHaveBeenCalledWith(["m1"], "f1"));
  });

  it("collegato: si vede ritirato, fatturato e differenza, e non è più fra i non pagati", async () => {
    vi.mocked(listMateriali).mockResolvedValue([{ ...riga, fattura_id: "f1" }]);
    vi.mocked(listFatturePerMateriali).mockResolvedValue([fattura]);
    render(<DaSistemare />, { wrapper: MemoryRouter });
    expect((await screen.findByText(/differenza/)).textContent).toMatch(/300.*500.*200/);
    expect(screen.queryByText("Materiale ritirato, non pagato")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Scollega cemento/ }));
    await waitFor(() => expect(collegaMateriali).toHaveBeenCalledWith(["m1"], null));
  });

  it("mostra ritirato finora contro il previsto, e il promemoria non si ignora", async () => {
    vi.mocked(listMateriali).mockResolvedValue([
      { id: "m1", da_sistemare_id: "v1", data: "2026-12-25", descrizione: "cemento", importo_ivato: 300, piano_voce_id: "p1" },
    ]);
    render(<DaSistemare />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/Lavori edili: ritirato e non ancora fatturato/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Ignora:/ })).toBeNull();
  });
});
