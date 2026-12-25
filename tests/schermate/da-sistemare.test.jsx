import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DaSistemare from "../../src/pages/assistente/DaSistemare";
import {
  annotaDaSistemare,
  eliminaDaSistemare,
  listDaSistemare,
  listDaSistemareChiuse,
  segnaDaSistemare,
} from "../../src/lib/api/daSistemare";

vi.mock("../../src/lib/api/materiali", () => ({
  listMateriali: vi.fn(() => Promise.resolve([])),
  listFatturePerMateriali: vi.fn(() => Promise.resolve([])),
  collegaMateriali: vi.fn(),
  listVociDelPiano: vi.fn(() => Promise.resolve([])),
  registraMateriale: vi.fn(),
  togliMateriale: vi.fn(),
}));
vi.mock("../../src/lib/api/daSistemare", () => ({
  annotaDaSistemare: vi.fn(),
  listDaSistemare: vi.fn(),
  urlFotoDaSistemare: vi.fn(),
  listDaSistemareChiuse: vi.fn(),
  segnaDaSistemare: vi.fn(),
  eliminaDaSistemare: vi.fn(),
}));
vi.mock("../../src/lib/api/assistenteFoto", () => ({ preparaFoto: vi.fn() }));

const scrivi = (testo) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value: testo } });
const salva = () => fireEvent.click(screen.getByRole("button", { name: "Salva" }));

describe("«Da sistemare» dal telefono", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(annotaDaSistemare).mockReset().mockResolvedValue("id-1");
    vi.mocked(listDaSistemare).mockReset().mockResolvedValue([]);
    vi.mocked(listDaSistemareChiuse).mockReset().mockResolvedValue([]);
    vi.mocked(segnaDaSistemare).mockReset().mockResolvedValue();
    vi.mocked(eliminaDaSistemare).mockReset().mockResolvedValue({});
  });

  it("senza foto e senza testo non si salva", () => {
    render(<DaSistemare />, { wrapper: MemoryRouter });
    expect(screen.getByRole("button", { name: "Salva" })).toHaveProperty("disabled", true);
  });

  it("salva due righe, dice che non ha registrato niente e svuota il campo", async () => {
    render(<DaSistemare />, { wrapper: MemoryRouter });
    scrivi("ritirati 10 sacchi di cemento");
    salva();
    expect(await screen.findByText("Salvato. Non ho registrato niente.")).toBeTruthy();
    expect(screen.getByRole("textbox").value).toBe("");
  });

  it("«Riprova» dopo un guasto ripassa la stessa chiave; il promemoria dopo ne ha un'altra", async () => {
    vi.mocked(annotaDaSistemare).mockRejectedValueOnce(new Error("rete caduta"));
    render(<DaSistemare />, { wrapper: MemoryRouter });
    scrivi("bolletta da pagare");
    salva();
    expect((await screen.findByRole("alert")).textContent).toContain("rete caduta");
    expect(screen.getByRole("textbox").value).toBe("bolletta da pagare");
    salva();
    await screen.findByText("Salvato. Non ho registrato niente.");
    scrivi("un'altra cosa");
    salva();
    await waitFor(() => expect(annotaDaSistemare).toHaveBeenCalledTimes(3));
    const chiavi = vi.mocked(annotaDaSistemare).mock.calls.map((c) => c[0].chiave);
    expect(chiavi[1]).toBe(chiavi[0]);
    expect(chiavi[2]).not.toBe(chiavi[0]);
  });

  it("se dopo un guasto il testo cambia, è un altro promemoria: chiave nuova", async () => {
    vi.mocked(annotaDaSistemare).mockRejectedValueOnce(new Error("risposta persa"));
    render(<DaSistemare />, { wrapper: MemoryRouter });
    scrivi("primo promemoria");
    salva();
    await screen.findByRole("alert");
    scrivi("tutt'altra cosa");
    salva();
    await waitFor(() => expect(annotaDaSistemare).toHaveBeenCalledTimes(2));
    const chiavi = vi.mocked(annotaDaSistemare).mock.calls.map((c) => c[0].chiave);
    expect(chiavi[1]).not.toBe(chiavi[0]);
  });

  it("il testo non salvato resta se si esce e si rientra", () => {
    const prima = render(<DaSistemare />, { wrapper: MemoryRouter });
    scrivi("da non perdere");
    prima.unmount();
    render(<DaSistemare />, { wrapper: MemoryRouter });
    expect(screen.getByRole("textbox").value).toBe("da non perdere");
  });

  const voce = { id: "v1", testo: "bolletta", foto_path: null, creata_il: "2026-12-25T10:00:00Z" };

  it("un promemoria aperto si segna fatto o ignorato, e non si elimina", async () => {
    vi.mocked(listDaSistemare).mockResolvedValue([voce]);
    render(<DaSistemare />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole("button", { name: /^Fatta:/ }));
    await waitFor(() => expect(segnaDaSistemare).toHaveBeenCalledWith("v1", "sistemata"));
    expect(screen.queryByRole("button", { name: "Elimina" })).toBeNull();
  });

  it("un promemoria chiuso si riapre, e si elimina solo dopo la conferma", async () => {
    vi.mocked(listDaSistemareChiuse).mockResolvedValue([
      { ...voce, stato: "ignorata", chiusa_il: "2026-12-25T11:00:00Z" },
    ]);
    render(<DaSistemare />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole("button", { name: "Elimina" }));
    expect(eliminaDaSistemare).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sì, elimina" }));
    await waitFor(() => expect(eliminaDaSistemare).toHaveBeenCalledWith("v1"));
    await screen.findByText("Eliminata.");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Riapri:/ }).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: /^Riapri:/ }));
    await waitFor(() => expect(segnaDaSistemare).toHaveBeenCalledWith("v1", "aperta"));
  });

  it("un gesto che fallisce lo dice", async () => {
    vi.mocked(listDaSistemare).mockResolvedValue([voce]);
    vi.mocked(segnaDaSistemare).mockRejectedValue(new Error("rete caduta"));
    render(<DaSistemare />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole("button", { name: /^Ignora:/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("rete caduta");
  });

  it("un elenco che non si legge lo dice, non finge «niente in sospeso»", async () => {
    vi.mocked(listDaSistemare).mockRejectedValue(new Error("non risponde"));
    render(<DaSistemare />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/Non sono riuscito a leggere l'elenco/)).toBeTruthy();
    expect(screen.queryByText("Niente in sospeso.")).toBeNull();
  });
});
