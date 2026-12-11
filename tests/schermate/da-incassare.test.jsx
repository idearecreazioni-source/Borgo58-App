import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// «DA INCASSARE» IN CASSA — 30/11/2026
// I conti chiusi «in seguito»: l'elenco del titolare, il nome da completare, il gesto «Incassa». Si guarda il testo DISEGNATO
// e quello che parte verso il database: la caparra si propone e non si scala da sola, e chi non l'ha letta non incassa.

const api = vi.hoisted(() => ({
  chiudiSenzaIncasso: vi.fn(),
  contiDaIncassare: vi.fn(),
  riepilogoChiusureInSeguito: vi.fn(),
  incassaContoDifferito: vi.fn(),
  nomeContoDaIncassare: vi.fn(),
  avvisoIncassoInMeseChiuso: vi.fn(),
  caparraDelConto: vi.fn(),
  incassaContoDifferitoConSconto: vi.fn(),
}));
vi.mock("../../src/lib/api/orders", () => api);
const cash = vi.hoisted(() => ({ listCausali: vi.fn() }));
vi.mock("../../src/lib/api/cash", () => cash);

const interruttore = vi.hoisted(() => ({ scontoIncassoAcceso: vi.fn(() => true) }));
vi.mock("../../src/lib/ambiente", () => interruttore);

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
    interruttore.scontoIncassoAcceso.mockReturnValue(true);
    Object.values(api).forEach((f) => f.mockReset());
    api.contiDaIncassare.mockResolvedValue([conto("a", "Tavolo 5")]);
    api.riepilogoChiusureInSeguito.mockResolvedValue([]);
    api.caparraDelConto.mockResolvedValue(null);
    api.incassaContoDifferito.mockResolvedValue(null);
    api.nomeContoDaIncassare.mockResolvedValue(undefined);
    api.avvisoIncassoInMeseChiuso.mockResolvedValue(null);
    api.incassaContoDifferitoConSconto.mockResolvedValue("dg1");
    cash.listCausali.mockReset();
    cash.listCausali.mockResolvedValue([{ id: "c1", label: "Cliente affezionato" }, { id: "c2", label: "Errore di cucina" }]);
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

  it("«Non lo incasserò» chiede il motivo e solo allora chiude senza incasso", async () => {
    api.chiudiSenzaIncasso.mockResolvedValue(undefined);
    disegna();
    fireEvent.click(await screen.findByRole("button", { name: "Chiudi senza incasso il conto Tavolo 5" }));
    const conferma = screen.getByRole("button", { name: "Chiudi senza incasso" });
    expect(conferma.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Perché non si incassa il conto Tavolo 5"), { target: { value: "Sparito senza pagare" } });
    fireEvent.click(conferma);
    await waitFor(() => expect(api.chiudiSenzaIncasso).toHaveBeenCalledWith("a", "Sparito senza pagare"));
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

  // SCONTO E OMAGGIO ALL'INCASSO (1/12/2026)
  const apriIncassa = async () => {
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    const contanti = await screen.findByText("Incassato in contanti");
    await waitFor(() => expect(contanti.disabled).toBe(false));
  };

  it("🔴 con l'interruttore spento non ci sono né «Sconto» né «Omaggio», e l'incasso resta quello di sempre", async () => {
    interruttore.scontoIncassoAcceso.mockReturnValue(false);
    await apriIncassa();
    expect(screen.queryByLabelText(/^Sconto,/)).toBeNull();
    expect(screen.queryByLabelText(/^Omaggio,/)).toBeNull();
    expect(screen.getByText("Incassato con la carta")).toBeTruthy();
  });

  it("il pannello Incassa ha anche «Sconto» e «Omaggio»", async () => {
    await apriIncassa();
    expect(screen.getByLabelText("Sconto, Tavolo 5, 42,50 €")).toBeTruthy();
    expect(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €")).toBeTruthy();
  });

  it("🔴 su un conto con la fattura non ci sono ne' sconto ne' omaggio, e lo dice", async () => {
    api.contiDaIncassare.mockResolvedValue([conto("a", "Tavolo 5", { documento_fiscale: "fattura_da_emettere" })]);
    await apriIncassa();
    expect(screen.queryByLabelText(/^Sconto,/)).toBeNull();
    expect(screen.queryByLabelText(/^Omaggio,/)).toBeNull();
    expect(document.body.textContent).toContain("si incassa com'è, senza sconto né omaggio");
  });

  it("🔴 l'omaggio senza «perché» non si conferma; col perché parte con importo zero e il totale che hai davanti", async () => {
    await apriIncassa();
    fireEvent.click(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €"));
    const conferma = await screen.findByLabelText("Conferma l'omaggio, Tavolo 5, 42,50 €");
    expect(conferma.disabled).toBe(true);
    await screen.findByText("Cliente affezionato");
    fireEvent.change(screen.getByLabelText("Perché? — obbligatorio"), { target: { value: "c1" } });
    await waitFor(() => expect(conferma.disabled).toBe(false));
    fireEvent.click(conferma);
    await waitFor(() =>
      expect(api.incassaContoDifferitoConSconto).toHaveBeenCalledWith("a", {
        isGift: true,
        fullAmount: 42.5,
        causaleId: "c1",
        scalaCaparra: false,
      })
    );
    expect(api.incassaContoDifferito).not.toHaveBeenCalled();
  });

  it("lo sconto vuole importo (minore del totale) e perché; parte col mezzo scelto", async () => {
    await apriIncassa();
    fireEvent.click(screen.getByLabelText("Sconto, Tavolo 5, 42,50 €"));
    const contanti = await screen.findByLabelText("Sconto, incassato in contanti, Tavolo 5, 42,50 €");
    await screen.findByText("Errore di cucina");
    fireEvent.change(screen.getByLabelText("Perché? — obbligatorio"), { target: { value: "c2" } });
    expect(contanti.disabled).toBe(true); // manca l'importo
    fireEvent.change(screen.getByLabelText("Prezzo finale dopo lo sconto"), { target: { value: "42.5" } });
    expect(contanti.disabled).toBe(true); // lo sconto zero e' un omaggio mancato: non e' uno sconto
    fireEvent.change(screen.getByLabelText("Prezzo finale dopo lo sconto"), { target: { value: "35" } });
    await waitFor(() => expect(contanti.disabled).toBe(false));
    fireEvent.click(screen.getByLabelText("Sconto, incassato con la carta, Tavolo 5, 42,50 €"));
    await waitFor(() =>
      expect(api.incassaContoDifferitoConSconto).toHaveBeenCalledWith("a", {
        isGift: false,
        fullAmount: 42.5,
        collectedAmount: 35,
        causaleId: "c2",
        mezzo: "carta",
        scalaCaparra: false,
      })
    );
  });

  it("🔴 con una caparra da proporre anche sconto e omaggio aspettano la scelta, e la manda", async () => {
    api.caparraDelConto.mockResolvedValue({ si_puo_scalare: true, frase: "Caparra di 8 €." });
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    await screen.findByText("Scala la caparra");
    expect(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €").disabled).toBe(true);
    fireEvent.click(screen.getByText("Scala la caparra"));
    await waitFor(() => expect(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €").disabled).toBe(false));
    fireEvent.click(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €"));
    expect(document.body.textContent).toContain("la caparra, se la scali, torna intera al cliente in contanti");
    await screen.findByText("Cliente affezionato");
    fireEvent.change(screen.getByLabelText("Perché? — obbligatorio"), { target: { value: "c1" } });
    const conferma = screen.getByLabelText("Conferma l'omaggio, Tavolo 5, 42,50 €");
    await waitFor(() => expect(conferma.disabled).toBe(false));
    fireEvent.click(conferma);
    await waitFor(() =>
      expect(api.incassaContoDifferitoConSconto).toHaveBeenCalledWith("a", expect.objectContaining({ isGift: true, scalaCaparra: true }))
    );
  });

  it("🔴 sconto con caparra: dice quanto si prende adesso, e che lo scontrino non esce da qui", async () => {
    api.caparraDelConto.mockResolvedValue({ si_puo_scalare: true, importo: 8, frase: "da incassare adesso 34,50 €" });
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    fireEvent.click(await screen.findByText("Scala la caparra"));
    const sconto = screen.getByLabelText("Sconto, Tavolo 5, 42,50 €");
    await waitFor(() => expect(sconto.disabled).toBe(false));
    fireEvent.click(sconto);
    expect(document.body.textContent).toContain("si fa a mano sul registratore");
    expect(document.body.textContent).not.toContain("da incassare adesso 34,50");
    const campo = screen.getByLabelText("Prezzo finale dopo lo sconto");
    fireEvent.change(campo, { target: { value: "35" } });
    expect(document.querySelector("[data-adesso]").textContent).toMatch(/Da incassare adesso: 27,00/);
    fireEvent.change(campo, { target: { value: "5" } });
    expect(document.querySelector("[data-adesso]").textContent).toMatch(/Da restituire in contanti: 3,00/);
  });

  it("🔴 sconto diviso: la carta è il resto di quello che si prende adesso, e le due quote partono insieme", async () => {
    api.caparraDelConto.mockResolvedValue({ si_puo_scalare: true, importo: 8, frase: "Caparra di 8 €." });
    disegna();
    await waitFor(() => screen.getByText(/Tavolo 5/));
    fireEvent.click(screen.getByText("Incassa"));
    fireEvent.click(await screen.findByText("Scala la caparra"));
    const sconto = screen.getByLabelText("Sconto, Tavolo 5, 42,50 €");
    await waitFor(() => expect(sconto.disabled).toBe(false));
    fireEvent.click(sconto);
    await screen.findByText("Errore di cucina");
    fireEvent.change(screen.getByLabelText("Perché? — obbligatorio"), { target: { value: "c2" } });
    fireEvent.change(screen.getByLabelText("Prezzo finale dopo lo sconto"), { target: { value: "35" } });
    fireEvent.click(screen.getByText("Dividi contanti e carta"));
    const conferma = screen.getByLabelText("Conferma la divisione dello sconto, Tavolo 5, 42,50 €");
    expect(conferma.disabled).toBe(true);
    const quota = screen.getByLabelText("Quanto in contanti");
    const prezzo = screen.getByLabelText("Prezzo finale dopo lo sconto");
    fireEvent.change(prezzo, { target: { value: "5" } }); // la caparra copre tutto: niente da dividere
    expect(document.body.textContent).toContain("niente da dividere");
    expect(conferma.disabled).toBe(true);
    fireEvent.change(prezzo, { target: { value: "35" } });
    fireEvent.change(quota, { target: { value: "27" } }); // tutto in contanti: non è una divisione
    expect(conferma.disabled).toBe(true);
    fireEvent.change(quota, { target: { value: "10.10" } });
    expect(document.querySelector("[data-con-la-carta]").textContent).toMatch(/Con la carta: 16,90/);
    await waitFor(() => expect(conferma.disabled).toBe(false));
    fireEvent.click(conferma);
    await waitFor(() =>
      expect(api.incassaContoDifferitoConSconto).toHaveBeenCalledWith("a", {
        isGift: false,
        fullAmount: 42.5,
        collectedAmount: 35,
        causaleId: "c2",
        pagamenti: [
          { mezzo: "contante", importo: 10.1 },
          { mezzo: "carta", importo: 16.9 },
        ],
        scalaCaparra: true,
      })
    );
  });

  it("🔴 se i motivi non si leggono non si conferma niente, e lo dice", async () => {
    cash.listCausali.mockRejectedValue(new Error("rete"));
    await apriIncassa();
    fireEvent.click(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €"));
    await screen.findByText(/Non riesco a leggere i motivi di sconto e omaggio/);
    expect(screen.getByLabelText("Conferma l'omaggio, Tavolo 5, 42,50 €").disabled).toBe(true);
  });

  it("dopo un errore del database lo mostra e rilegge l'elenco prima di riproporre i pulsanti", async () => {
    api.incassaContoDifferitoConSconto.mockRejectedValue(new Error("Il totale e' cambiato mentre incassavi il conto"));
    await apriIncassa();
    fireEvent.click(screen.getByLabelText("Omaggio, Tavolo 5, 42,50 €"));
    await screen.findByText("Cliente affezionato");
    fireEvent.change(screen.getByLabelText("Perché? — obbligatorio"), { target: { value: "c1" } });
    const conferma = screen.getByLabelText("Conferma l'omaggio, Tavolo 5, 42,50 €");
    await waitFor(() => expect(conferma.disabled).toBe(false));
    fireEvent.click(conferma);
    await waitFor(() => expect(document.body.textContent).toContain("Il totale e' cambiato"));
    await waitFor(() => expect(api.contiDaIncassare).toHaveBeenCalledTimes(2));
  });
});
