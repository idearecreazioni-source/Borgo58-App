import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const finte = vi.hoisted(() => ({ lista: vi.fn(), registra: vi.fn(), sposta: vi.fn(), inAttesa: vi.fn(), carta: vi.fn(), rate: vi.fn(), creaRate: vi.fn(), chiudi: vi.fn(), riapri: vi.fn(), cancella: vi.fn() }));
vi.mock("../../src/lib/api/cash", () => ({
  listScadenzePreviste: finte.rate,
  chiudiScadenzaPrevista: finte.chiudi,
  riapriScadenzaPrevista: finte.riapri,
  aggiornaScadenzaPrevista: vi.fn(),
}));
vi.mock("../../src/lib/api/speseDaCollocare", () => ({ contaSpeseDaCollocare: finte.inAttesa }));
vi.mock("../../src/lib/api/entities", () => ({ getEntities: async () => ({ srls: { id: "casa" } }) }));
vi.mock("../../src/lib/api/contiDiCasa", () => ({
  listMovimentiDiCasa: finte.lista,
  registraDiCasa: finte.registra,
  sposta: finte.sposta,
  correggiDiCasa: vi.fn(),
  cancellaDiCasa: finte.cancella,
  registraConCarta: finte.carta,
  creaRate: finte.creaRate,
  cancellaRata: vi.fn(),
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
    finte.rate.mockResolvedValue([]);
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

  it("con la carta c/c la spesa non passa dai contanti", async () => {
    await apri();
    premi("Ho speso");
    scrivi("30");
    premi("Carta c/c");
    premi("Spesa");
    premi("Salva");
    await waitFor(() => expect(finte.carta).toHaveBeenCalledTimes(1));
    expect(finte.carta.mock.calls[0][0]).toMatchObject({ entityId: "casa", importo: 30, categoria: "Spesa" });
    expect(finte.registra).not.toHaveBeenCalled();
  });

  it("una bolletta in 6 rate crea 6 scadenze mensili", async () => {
    await apri();
    premi("Ho rateizzato una bolletta");
    fireEvent.change(screen.getByLabelText("Che bolletta"), { target: { value: "Luce" } });
    fireEvent.change(screen.getByLabelText("Totale €"), { target: { value: "240,00" } });
    fireEvent.change(screen.getByLabelText("Quante rate"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Prima rata il"), { target: { value: "2027-01-31" } });
    premi("Crea le rate");
    await waitFor(() => expect(finte.creaRate).toHaveBeenCalledTimes(1));
    const [ente, rate] = finte.creaRate.mock.calls[0];
    expect(ente).toBe("casa");
    expect(rate).toHaveLength(6);
    expect(rate[1]).toEqual({ descrizione: "Luce · rata 2 di 6", importo: 40, scadeIl: "2027-02-28" });
  });

  it("«Pagata in contanti» registra la spesa e chiude la rata", async () => {
    finte.rate.mockResolvedValue([{ id: "r1", descrizione: "Luce · rata 1 di 6", importo: 40, scade_il: "2027-01-31", ogni_mesi: 0, mezzo: "cassa" }]);
    await apri();
    fireEvent.click(await screen.findByRole("button", { name: /Luce · rata 1 di 6/ }));
    premi("Pagata in contanti");
    await waitFor(() => expect(finte.chiudi).toHaveBeenCalledWith("r1"));
    expect(finte.registra.mock.calls[0][0]).toMatchObject({ importo: 40, mezzo: "cassa", rata: "r1", categoria: "Casa e bollette" });
  });

  it("cancellando la spesa di una rata, la rata torna da pagare", async () => {
    finte.lista.mockResolvedValue([
      { id: "m", movement_date: "2026-01-02", direction: "uscita", amount: 40, mezzo: "cassa", causale: { label: "Casa e bollette" }, riferimento_pagamento: "rata:r1" },
    ]);
    await apri();
    fireEvent.click(screen.getByRole("button", { name: /Casa e bollette/ }));
    premi("Cancella");
    premi("Sì, cancella");
    await waitFor(() => expect(finte.riapri).toHaveBeenCalledWith("r1"));
    expect(finte.cancella).toHaveBeenCalledWith(["m"]);
  });
});
