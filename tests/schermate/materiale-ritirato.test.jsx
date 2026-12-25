import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DaSistemare from "../../src/pages/assistente/DaSistemare";
import { listDaSistemare, listDaSistemareChiuse } from "../../src/lib/api/daSistemare";
import { listMateriali, listVociDelPiano, registraMateriale } from "../../src/lib/api/materiali";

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

  it("mostra ritirato finora contro il previsto, e il promemoria non si ignora", async () => {
    vi.mocked(listMateriali).mockResolvedValue([
      { id: "m1", da_sistemare_id: "v1", data: "2026-12-25", descrizione: "cemento", importo_ivato: 300, piano_voce_id: "p1" },
    ]);
    render(<DaSistemare />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/Lavori edili: ritirato finora/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Ignora:/ })).toBeNull();
  });
});
