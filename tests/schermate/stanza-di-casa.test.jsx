// «Conti» di casa dentro work (31/12/2026): la stanza privata.

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const finte = vi.hoisted(() => ({
  mia: vi.fn(),
  lista: vi.fn(),
  registra: vi.fn(),
  rate: vi.fn(),
  pagata: vi.fn(),
  azienda: vi.fn(),
  scontrini: vi.fn(),
  registraScontrino: vi.fn(),
  togliScontrino: vi.fn(),
  fotografa: vi.fn(),
  prepara: vi.fn(),
}));

vi.mock("../../src/lib/api/scontriniPrivati", () => ({
  listScontriniPrivati: finte.scontrini,
  storiaNegoziPrivati: async () => [],
  urlFotoPrivata: async () => "https://esempio.invalid/f.jpg",
  fotografaScontrino: finte.fotografa,
  eliminaScontrinoPrivato: finte.togliScontrino,
  registraScontrinoPrivato: finte.registraScontrino,
}));
vi.mock("../../src/lib/api/assistenteFoto", () => ({ preparaFoto: finte.prepara }));

vi.mock("../../src/lib/api/contiPrivati", () => ({
  laStanzaEMia: finte.mia,
  listMovimentiPrivati: finte.lista,
  registraPrivato: finte.registra,
  listRatePrivate: finte.rate,
  pagataRataPrivata: finte.pagata,
}));
// Tutto ciò che è dell'azienda: nella stanza non va chiamato.
vi.mock("../../src/lib/api/contiDiCasa", () => ({ listMovimentiDiCasa: finte.azienda, storiaNegozi: finte.azienda }));
vi.mock("../../src/lib/api/speseDaCollocare", () => ({ listSpeseDaCollocare: finte.azienda }));
vi.mock("../../src/lib/api/entities", () => ({ getEntities: finte.azienda }));
vi.mock("../../src/lib/api/cash", () => ({ listScadenzePreviste: finte.azienda }));

import StanzaDiCasa from "../../src/pages/casa/StanzaDiCasa";
import { testoDi } from "../../src/components/useSegnala";

const apri = () =>
  render(
    <MemoryRouter>
      <StanzaDiCasa />
    </MemoryRouter>,
  );

describe("La stanza di casa in work", () => {
  beforeEach(() => {
    finte.mia.mockResolvedValue(true);
    finte.lista.mockResolvedValue([]);
    finte.rate.mockResolvedValue([]);
    finte.registra.mockResolvedValue("m1");
    finte.pagata.mockResolvedValue();
    finte.scontrini.mockResolvedValue([]);
    finte.registraScontrino.mockResolvedValue();
    finte.fotografa.mockResolvedValue({ avviso: null });
    finte.prepara.mockResolvedValue({ base64: "AA==", tipo: "image/jpeg" });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("a chi non è il proprietario resta chiusa e non legge niente", async () => {
    finte.mia.mockResolvedValue(false);
    apri();
    expect(await screen.findByText("La stanza di casa non è aperta per questo accesso.")).toBeTruthy();
    expect(finte.lista).not.toHaveBeenCalled();
  });

  it("al proprietario mostra i conti, senza MEMO e senza toccare l'azienda", async () => {
    const { container } = apri();
    await screen.findByRole("heading", { name: "Conti di casa" });
    await screen.findByRole("region", { name: "Bollette a rate" });
    expect(screen.queryByRole("link", { name: "Dillo a MEMO" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Scontrini registrati" })).toBeNull();
    expect(screen.getByRole("button", { name: "Fotografa uno scontrino" })).toBeTruthy();
    expect(finte.azienda).not.toHaveBeenCalled();
    expect(container.querySelector("[data-riservato] h1")).toBeTruthy();
  });

  it("pagando una rata la lega alla spesa appena scritta", async () => {
    finte.rate.mockResolvedValue([{ id: "r1", descrizione: "Acqua · rata 1 di 2", importo: 30, scade_il: "2027-01-10" }]);
    apri();
    fireEvent.click(await screen.findByRole("button", { name: /Acqua/ }));
    fireEvent.click(screen.getByRole("button", { name: "Pagata in contanti" }));
    await waitFor(() => expect(finte.pagata).toHaveBeenCalledWith("r1", "m1"));
    expect(finte.registra.mock.calls[0][0]).toMatchObject({ importo: 30, rata: "r1", mezzo: "cassa" });
  });

  it("uno scontrino si registra con l'importo, il giorno e la categoria scelti", async () => {
    finte.scontrini.mockResolvedValue([
      { id: "s1", importo: 12.5, data: "2026-12-30", controparte: "Negozio finto", creata_il: "2026-12-30T10:00:00Z" },
    ]);
    apri();
    fireEvent.click(await screen.findByRole("button", { name: "Spesa" }));
    fireEvent.click(screen.getByRole("button", { name: "Pagato con carta c/c: registra" }));
    await waitFor(() => expect(finte.registraScontrino).toHaveBeenCalled());
    expect(finte.registraScontrino.mock.calls[0][1]).toMatchObject({
      importo: "12.5",
      data: "2026-12-30",
      categoria: "Spesa",
      carta: true,
    });
    expect(finte.azienda).not.toHaveBeenCalled();
  });

  it("se la foto non si salva, «Riprova» ripassa la stessa chiave", async () => {
    finte.fotografa.mockRejectedValueOnce(new Error("Rete assente"));
    const { container } = apri();
    await screen.findByRole("button", { name: "Fotografa uno scontrino" });
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(["x"], "s.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Riprova" }));
    await waitFor(() => expect(finte.fotografa).toHaveBeenCalledTimes(2));
    expect(finte.fotografa.mock.calls[1][1]).toBe(finte.fotografa.mock.calls[0][1]);
  });

  it("una segnalazione non copia il testo marcato riservato", () => {
    const main = document.createElement("main");
    main.innerHTML = '<p>Titolo</p><div data-riservato=""><input name="Importo" value="99" /><p>Saldo 1234</p></div>';
    Object.defineProperty(main, "innerText", { value: "Titolo\nSaldo 1234" });
    Object.defineProperty(main.querySelector("[data-riservato]"), "innerText", { value: "Saldo 1234" });
    const testo = testoDi(main);
    expect(testo).toContain("Titolo");
    expect(testo).not.toMatch(/1234|99/);
  });
});
