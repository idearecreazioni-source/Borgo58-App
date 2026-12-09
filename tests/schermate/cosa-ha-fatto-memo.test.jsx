import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const recenti = vi.hoisted(() => vi.fn());
const azioni = vi.hoisted(() => vi.fn());
vi.mock("../../src/lib/api/voce", () => ({
  dettatureRecenti: (...a) => recenti(...a),
  azioniDellaDettatura: (...a) => azioni(...a),
}));

const { default: CosaHaFattoMemo } = await import("../../src/pages/memo/CosaHaFattoMemo");
const vista = () =>
  render(
    <MemoryRouter>
      <CosaHaFattoMemo />
    </MemoryRouter>,
  );

const RIGA = {
  id: "d1",
  testo: "segna il pesce spada nella spesa spicciola",
  provenienza: "app",
  esito: "capita",
  costo_euro: 0.0012,
  quando: "2026-12-08T10:00:00Z",
  azioni: 1,
  eseguite: 0,
  in_attesa: 1,
};

describe("Cosa ha fatto MEMO", () => {
  beforeEach(() => {
    recenti.mockReset();
    azioni.mockReset();
  });

  it("mostra cosa è stato detto e, aprendo, come è andata ogni azione", async () => {
    recenti.mockResolvedValue([RIGA]);
    azioni.mockResolvedValue([{ id: "a1", stato: "in_attesa", frase: "Spesa spicciola → pesce spada", motivo: "Aspetta il tuo sì", errore: null }]);
    vista();
    expect(await screen.findByText(/segna il pesce spada/)).toBeTruthy();
    expect(azioni).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Vedi come è andata/ }));
    expect(await screen.findByText(/Spesa spicciola → pesce spada/)).toBeTruthy();
    expect(azioni).toHaveBeenCalledWith("d1");
  });

  it("dice quando non ha dettato niente, e NON lo dice se la lettura è fallita", async () => {
    recenti.mockResolvedValueOnce([]);
    const prima = vista();
    expect(await screen.findByText(/non hai dettato niente/)).toBeTruthy();
    prima.unmount();
    recenti.mockRejectedValueOnce(new Error("rete"));
    vista();
    expect(await screen.findByText(/Non riesco a leggere le dettature/)).toBeTruthy();
    expect(screen.queryByText(/non hai dettato niente/)).toBeNull();
  });

  it("se il dettaglio non si legge lo dice, e Riprova lo rilegge", async () => {
    recenti.mockResolvedValue([RIGA]);
    azioni.mockRejectedValueOnce(new Error("rete"));
    vista();
    fireEvent.click(await screen.findByRole("button", { name: /Vedi come è andata/ }));
    expect(await screen.findByText(/Non riesco a leggere le azioni/)).toBeTruthy();
    azioni.mockResolvedValue([{ id: "a1", stato: "eseguita", frase: "Fatto davvero", motivo: null, errore: null }]);
    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    expect(await screen.findByText(/Fatto davvero/)).toBeTruthy();
  });
});
