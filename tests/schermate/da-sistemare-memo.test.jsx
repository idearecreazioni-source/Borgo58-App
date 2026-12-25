import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BannerPromemoria from "../../src/components/BannerPromemoria";
import ScattaFoto from "../../src/components/ScattaFoto";
import DaSistemare from "../../src/pages/assistente/DaSistemare";
import { listDaSistemare, listDaSistemareChiuse, segnaDaSistemare } from "../../src/lib/api/daSistemare";
import { leggiFoto, preparaFoto } from "../../src/lib/api/assistenteFoto";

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
  eliminaDaSistemare: vi.fn(),
  listDaSistemare: vi.fn(),
  listDaSistemareChiuse: vi.fn(),
  segnaDaSistemare: vi.fn(),
  urlFotoDaSistemare: vi.fn(),
}));
vi.mock("../../src/lib/api/assistenteFoto", () => ({ preparaFoto: vi.fn(), leggiFoto: vi.fn() }));

const voce = { id: "v1", testo: "bolletta 50 euro", foto_path: "da-sistemare/x.jpg", creata_il: "2026-12-25T10:00:00Z" };
const conRouter = (nodo) => render(<MemoryRouter>{nodo}</MemoryRouter>);

describe("«Sistema con MEMO»", () => {
  beforeEach(() => {
    vi.mocked(listDaSistemare).mockReset().mockResolvedValue([voce]);
    vi.mocked(listDaSistemareChiuse).mockReset().mockResolvedValue([]);
    vi.mocked(segnaDaSistemare).mockReset().mockResolvedValue();
    vi.mocked(preparaFoto).mockReset().mockResolvedValue({ base64: "aaa", tipo: "image/jpeg", anteprima: "data:," });
    vi.mocked(leggiFoto).mockReset().mockResolvedValue({ esito: "letta", riconosciuto: "altro" });
  });

  it("una voce aperta porta a MEMO voce e a MEMO foto, senza chiamare il modello", async () => {
    conRouter(<DaSistemare />);
    const voceMemo = await screen.findByRole("link", { name: /^Sistema con MEMO:/ });
    expect(voceMemo.getAttribute("href")).toBe("/detta");
    expect(screen.getByRole("link", { name: /^Fai leggere la foto a MEMO:/ }).getAttribute("href")).toBe("/fotografa");
    expect(leggiFoto).not.toHaveBeenCalled();
  });

  it("con testo e foto avvisa di usarne uno solo", async () => {
    conRouter(<DaSistemare />);
    expect(await screen.findByText(/usa solo uno dei due/)).toBeTruthy();
  });

  it("mentre MEMO legge non si segna fatta", () => {
    conRouter(<BannerPromemoria promemoria={voce} occupato />);
    expect(screen.getByRole("button", { name: "Ho finito: segna fatto" }).disabled).toBe(true);
  });

  it("si segna fatta solo col tocco", async () => {
    conRouter(<BannerPromemoria promemoria={voce} />);
    expect(segnaDaSistemare).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ho finito: segna fatto" }));
    expect(await screen.findByText("Segnato come fatto.")).toBeTruthy();
    expect(segnaDaSistemare).toHaveBeenCalledWith("v1", "sistemata");
  });

  it("una foto passata da fuori si legge una volta sola, e si dichiara tale", async () => {
    const file = new Blob(["x"], { type: "image/jpeg" });
    const onLetto = vi.fn();
    const { rerender } = render(<ScattaFoto fileIniziale={file} onLetto={onLetto} />);
    await waitFor(() => expect(onLetto).toHaveBeenCalledWith(expect.anything(), expect.anything(), true));
    rerender(<ScattaFoto fileIniziale={file} onLetto={onLetto} />);
    expect(leggiFoto).toHaveBeenCalledTimes(1);
  });
});
