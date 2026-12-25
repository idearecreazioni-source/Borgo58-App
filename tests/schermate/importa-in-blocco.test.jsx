import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ImportaInBlocco from "../../src/components/ImportaInBlocco";
import { importaRicettaDaLink } from "../../src/lib/api/bozzeRicetta";
import { spesaAiDelMese } from "../../src/lib/api/assistenteFoto";
import { memoriaImport } from "../../src/lib/calcoli/linkInBlocco";

vi.mock("../../src/lib/api/bozzeRicetta", () => ({ importaRicettaDaLink: vi.fn() }));
vi.mock("../../src/lib/api/assistenteFoto", () => ({ spesaAiDelMese: vi.fn() }));

const elenco = "clove.kitchen/recipes/a clove.kitchen/recipes/b clove.kitchen/recipes/c";

describe("importare tanti link", () => {
  beforeEach(() => {
    memoriaImport.presi.clear();
    memoriaImport.gesti.clear();
    vi.mocked(importaRicettaDaLink).mockReset().mockResolvedValue({ bozzaId: "x", avviso: null });
    vi.mocked(spesaAiDelMese).mockReset().mockResolvedValue({ blocca: false });
  });

  const incolla = (bozze = []) => {
    render(<ImportaInBlocco bozze={bozze} onFinito={vi.fn()} />, { wrapper: MemoryRouter });
    fireEvent.change(screen.getByLabelText(/Incolla/), { target: { value: elenco } });
  };
  const premi = () => fireEvent.click(screen.getByRole("button", { name: /^Importa/ }));

  it("salta i già importati e dice i falliti", async () => {
    vi.mocked(importaRicettaDaLink)
      .mockResolvedValueOnce({ bozzaId: "1", avviso: null })
      .mockRejectedValueOnce(new Error("Questa ricetta non esiste più."));
    incolla([{ origine_riferimento: "https://clove.kitchen/recipes/c" }]);
    expect(screen.getByText(/3 link: 1 già importati, 2 da leggere/)).toBeTruthy();
    premi();
    expect(await screen.findByText(/Finito: 1 importate come bozze, 1 non riuscite, su 2/)).toBeTruthy();
    expect(screen.getByText(/non esiste più/)).toBeTruthy();
    expect(importaRicettaDaLink).toHaveBeenCalledTimes(2);
  });

  it("al tetto di spesa si ferma", async () => {
    vi.mocked(spesaAiDelMese)
      .mockResolvedValueOnce({ blocca: false })
      .mockResolvedValue({ blocca: true, frase: "Hai raggiunto il tetto." });
    incolla();
    premi();
    expect((await screen.findByRole("alert")).textContent).toMatch(/tetto.*Ne restano 2/);
    expect(importaRicettaDaLink).toHaveBeenCalledTimes(1);
  });

  it("finito il giro, gli stessi link non si possono ripagare", async () => {
    incolla();
    premi();
    expect(await screen.findByText(/Finito: 3 importate/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Importa/ }).disabled).toBe(true);
  });

  it("senza l'elenco delle bozze non parte, per non fare doppioni", async () => {
    incolla(null);
    await waitFor(() => expect(screen.getByRole("button", { name: /^Importa/ }).disabled).toBe(true));
  });
});
