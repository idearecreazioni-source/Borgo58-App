import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// «DA INCASSARE» IN CASSA — 30/11/2026
// I conti chiusi «in seguito»: l'elenco del titolare, il nome da completare, il gesto «Incassa». Si guarda il testo DISEGNATO
// e quello che parte verso il database: la caparra si propone e non si scala da sola, e chi non l'ha letta non incassa.

const api = vi.hoisted(() => ({
  contiDaIncassare: vi.fn(),
  riepilogoChiusureInSeguito: vi.fn(),
  incassaContoDifferito: vi.fn(),
  nomeContoDaIncassare: vi.fn(),
  avvisoIncassoInMeseChiuso: vi.fn(),
  caparraDelConto: vi.fn(),
}));
vi.mock("../../src/lib/api/orders", () => api);

import DaIncassare from "../../src/pages/cassa/DaIncassare.jsx";

const conto = (id, tavolo, extra = {}) => ({
  order_id: id,
  tavolo,
  consumato_il: "2026-11-27T21:00:00Z",
  serata: "2026-11-27",
  giorni: 3,
  nome: null,
  coperti: 2,
  importo: 42.5,
  piatti: [{ nome: "Tagliatelle", quantita: 2 }],
  chiuso_da: "u1",
  chiuso_da_email: "sala@esempio.it",
  documento_fiscale: null,
  ...extra,
});

const disegna = () =>
  render(
    <MemoryRouter>
      <DaIncassare />
    </MemoryRouter>
  );

describe("Da incassare", () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    api.contiDaIncassare.mockResolvedValue([conto("a", "Tavolo 5")]);
    api.riepilogoChiusureInSeguito.mockResolvedValue([]);
    api.caparraDelConto.mockResolvedValue(null);
    api.incassaContoDifferito.mockResolvedValue(null);
    api.nomeContoDaIncassare.mockResolvedValue(undefined);
    api.avvisoIncassoInMeseChiuso.mockResolvedValue(null);
  });

  it("mostra il conto: tavolo, importo, da quanti giorni aspetta, chi l'ha chiuso, i piatti", async () => {
    disegna();
    await waitFor(() => expect(screen.getByText(/Tavolo 5/)).toBeTruthy());
    const t = document.body.textContent;
    expect(t).toContain("Aspetta da 3 giorni");
    expect(t).toContain("chiuso da sala@esempio.it");
    expect(t).toContain("2× Tagliatelle");
    expect(t).toMatch(/42,50/);
  });

  it("senza conti lo dice, e non scrive «Caricamento» per sempre", async () => {
    api.contiDaIncassare.mockResolvedValue([]);
    disegna();
    await waitFor(() => expect(screen.getByText("Nessun conto da incassare.")).toBeTruthy());
  });

  it("🔴 se la lettura fallisce dice «non lo so», non «nessuno»", async () => {
    api.contiDaIncassare.mockRejectedValue(new Error("rete"));
    disegna();
    await waitFor(() => expect(document.body.textContent).toContain("Non riesco a leggere i conti da incassare"));
    expect(document.body.textContent).not.toContain("Nessun conto da incassare");
  });

  it("il nome si completa uscendo dal campo, una volta sola se non cambia", async () => {
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    const campo = screen.getByLabelText("Chi deve pagare il conto Tavolo 5");
    fireEvent.change(campo, { target: { value: "  Rossi " } });
    fireEvent.blur(campo);
    await waitFor(() => expect(api.nomeContoDaIncassare).toHaveBeenCalledWith("a", "  Rossi "));
    expect(api.nomeContoDaIncassare).toHaveBeenCalledTimes(1);
  });

  it("senza caparra «Incassato in contanti» incassa subito, senza scalare niente", async () => {
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await waitFor(() => expect(api.caparraDelConto).toHaveBeenCalledWith("a"));
    const btn = await screen.findByText("Incassato in contanti");
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() =>
      expect(api.incassaContoDifferito).toHaveBeenCalledWith("a", { mezzo: "contante", scalaCaparra: false })
    );
  });

  it("🔴 con una caparra da proporre i pulsanti restano spenti finché non sceglie, e non scala se non lo dice", async () => {
    api.caparraDelConto.mockResolvedValue({ si_puo_scalare: true, frase: "Questo cliente ha già versato 50 € di caparra." });
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    const btn = await screen.findByText("Incassato con la carta");
    expect(btn.disabled).toBe(true);
    fireEvent.click(screen.getByText("Non scalarla"));
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() =>
      expect(api.incassaContoDifferito).toHaveBeenCalledWith("a", { mezzo: "carta", scalaCaparra: false })
    );
  });

  it("scegliendo «Scala la caparra» lo manda al database", async () => {
    api.caparraDelConto.mockResolvedValue({ si_puo_scalare: true, frase: "Caparra di 50 €." });
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await screen.findByText("Scala la caparra");
    fireEvent.click(screen.getByText("Scala la caparra"));
    const btn = screen.getByText("Incassato in contanti");
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() =>
      expect(api.incassaContoDifferito).toHaveBeenCalledWith("a", { mezzo: "contante", scalaCaparra: true })
    );
  });

  it("🔴 se la caparra non si legge non si incassa: lo dice e propone di riprovare", async () => {
    api.caparraDelConto.mockRejectedValue(new Error("rete"));
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await screen.findByText(/Non sono riuscito a controllare se questo cliente ha versato una caparra/);
    expect(screen.getByText("Incassato in contanti").disabled).toBe(true);
    expect(screen.getByText("Riprova")).toBeTruthy();
  });

  it("dopo l'incasso rilegge l'elenco", async () => {
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    const btn = await screen.findByText("Incassato in contanti");
    await waitFor(() => expect(btn.disabled).toBe(false));
    api.contiDaIncassare.mockResolvedValue([]);
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByText("Nessun conto da incassare.")).toBeTruthy());
  });

  it("il riepilogo per persona dice chi ha chiuso quanti conti e quanti aspettano", async () => {
    api.riepilogoChiusureInSeguito.mockResolvedValue([
      {
        chi: "u1",
        email: "sala@esempio.it",
        chiusi: 3,
        incassati: 1,
        ancora_da_incassare: 2,
        importo_chiuso: 120,
        importo_ancora_da_incassare: 80,
        attesa_massima_giorni: 5,
      },
    ]);
    disegna();
    await waitFor(() => expect(document.querySelector("[data-riepilogo-in-seguito]")).toBeTruthy());
    const t = document.querySelector("[data-riepilogo-in-seguito]").textContent;
    expect(t).toContain("sala@esempio.it: 3 conti chiusi");
    expect(t).toContain("1 incassati");
    expect(t).toContain("2 ancora da incassare");
    expect(t).toContain("il più vecchio da 5 giorni");
  });

  it("se il riepilogo non si legge la pagina resta quella dei conti", async () => {
    api.riepilogoChiusureInSeguito.mockRejectedValue(new Error("rete"));
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    expect(document.querySelector("[data-riepilogo-in-seguito]")).toBeNull();
  });

  it("🔴 salvare il nome NON ricarica l'elenco: il pannello Incassa aperto resta dov'e", async () => {
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await screen.findByText("Incassato in contanti");
    const campo = screen.getByLabelText("Chi deve pagare il conto Tavolo 5");
    fireEvent.change(campo, { target: { value: "Rossi" } });
    fireEvent.blur(campo);
    await waitFor(() => expect(api.nomeContoDaIncassare).toHaveBeenCalled());
    expect(api.contiDaIncassare).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Incassato in contanti")).toBeTruthy();
  });

  it("dopo un errore d'incasso rilegge l'elenco prima di riproporre i pulsanti", async () => {
    api.incassaContoDifferito.mockRejectedValue(new Error("rete"));
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    const btn = await screen.findByText("Incassato in contanti");
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(api.contiDaIncassare).toHaveBeenCalledTimes(2));
  });

  it("🔴 se il mese del consumo e' chiuso lo dice, e NON blocca l'incasso", async () => {
    api.avvisoIncassoInMeseChiuso.mockResolvedValue("Questo conto e' stato consumato il 28/11/2026 e quel mese e' gia' chiuso.");
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await waitFor(() => expect(document.querySelector("[data-avviso-mese-chiuso]")).toBeTruthy());
    const btn = await screen.findByText("Incassato in contanti");
    await waitFor(() => expect(btn.disabled).toBe(false));
  });

  it("senza avviso non scrive nessun riquadro", async () => {
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await screen.findByText("Incassato in contanti");
    expect(document.querySelector("[data-avviso-mese-chiuso]")).toBeNull();
  });
});
