import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const finte = vi.hoisted(() => ({
  get: vi.fn(),
  prezzo: vi.fn(),
  fabbisogno: vi.fn(),
  promemoria: vi.fn(),
  registra: vi.fn(),
  ricette: vi.fn(),
}));

vi.mock("../../src/lib/api/preventivi", () => ({
  accettaPreventivo: vi.fn(),
  fabbisognoPreventivo: (...argomenti) => finte.fabbisogno(...argomenti),
  getPreventivo: (...argomenti) => finte.get(...argomenti),
  inviaPreventivoPerEmail: vi.fn(),
  nuovaVersionePreventivo: vi.fn(),
  prezzoPreventivo: (...argomenti) => finte.prezzo(...argomenti),
  promemoriaCaparra: (...argomenti) => finte.promemoria(...argomenti),
  registraFoglioPreventivo: (...argomenti) => finte.registra(...argomenti),
  salvaPreventivo: vi.fn(),
}));

vi.mock("../../src/lib/api/recipes", () => ({
  listRecipes: (...argomenti) => finte.ricette(...argomenti),
}));

vi.mock("../../src/lib/supabase", () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

const { default: PreventivoDetail } = await import("../../src/pages/calendario/PreventivoDetail");
const { testoCosaAccordato } = await import("../../src/pages/calendario/PromemoriaCaparra");

const PREVENTIVO = {
  id: "p-1",
  entity_id: "borgo",
  cliente_nome: "Giulia Finta",
  cliente_telefono: "333 000 0000",
  cliente_email: "giulia@example.test",
  data_evento: "2026-12-24",
  ora_evento: "20:30",
  persone: 8,
  stato: "accettato",
  righe: [],
};

const DATI_PRONTI = {
  pronto: true,
  versione_id: "v-1",
  cliente: "Giulia Finta",
  data_evento: "2026-12-24",
  ora_evento: "20:30",
  persone: 8,
  menu: [{ nome: "Cena d'inverno" }],
  extra: [{ descrizione: "Torta", quantita: 2, importo: 40 }],
  prezzo_a_persona: 50,
  totale: 400,
  caparra: 120,
  registrata_il: "2026-11-29",
  residuo: 280,
};

function apri() {
  return render(
    <MemoryRouter initialEntries={["/calendario-eventi/preventivi/p-1"]}>
      <Routes>
        <Route path="/calendario-eventi/preventivi/:id" element={<PreventivoDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

async function apriPromemoria() {
  apri();
  fireEvent.click(await screen.findByRole("button", { name: "Stampa promemoria caparra" }));
  await screen.findByText("Anteprima promemoria caparra");
}

beforeEach(() => {
  vi.clearAllMocks();
  finte.get.mockResolvedValue(PREVENTIVO);
  finte.prezzo.mockResolvedValue({ prezzo_a_persona: 50 });
  finte.fabbisogno.mockResolvedValue([]);
  finte.ricette.mockResolvedValue([]);
  finte.promemoria.mockResolvedValue(DATI_PRONTI);
  vi.spyOn(window, "print").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("promemoria caparra", () => {
  it("è un pulsante della sola vista cliente e la stampa normale non lo contiene", async () => {
    apri();
    expect(await screen.findByRole("button", { name: "Stampa promemoria caparra" })).toBeTruthy();
    expect(document.querySelector("[data-promemoria-caparra]")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Per me" }));
    expect(screen.queryByRole("button", { name: "Stampa promemoria caparra" })).toBeNull();
  });

  it("mostra due fogli uguali, senza contatti o costi", async () => {
    await apriPromemoria();

    const fogli = [...document.querySelectorAll("[data-foglio-promemoria]")];
    expect(fogli).toHaveLength(2);
    expect(fogli[0].textContent).toBe(fogli[1].textContent);
    expect(fogli[0].textContent).toMatch(/BORGO 58/);
    expect(fogli[0].textContent).toMatch(/Promemoria caparra/);
    expect(fogli[0].textContent).toMatch(/Giulia Finta/);
    expect(fogli[0].textContent).toMatch(/Cosa è stato accordato/);
    expect(fogli[0].textContent).toMatch(/Totale concordato/);
    expect(fogli[0].textContent).toMatch(/Caparra versata/);
    expect(fogli[0].textContent).toMatch(/registrata il/);
    expect(fogli[0].textContent).toMatch(/Residuo da saldare/);
    expect(fogli[0].textContent).toMatch(/Timbro e firma/);
    expect(fogli[0].textContent).toMatch(/Stampato il/);
    expect(fogli[0].textContent).not.toMatch(/ricevuta|333 000|example\.test|costo/i);
  });

  it.each([
    ["non_accettato", "Il preventivo non è stato accettato."],
    ["nessuna_caparra", "Non risulta una caparra registrata."],
    ["caparra_usata", "La caparra è già stata usata."],
    ["caparra_tenuta", "La caparra è stata trattenuta."],
    ["senza_prezzo", "Manca il totale concordato."],
    ["caparra_oltre_il_totale", "La caparra supera il totale."],
    ["evento_annullato", "L'evento è annullato."],
  ])("con %s mostra il motivo e non il foglio", async (motivo, motivoTesto) => {
    finte.promemoria.mockResolvedValueOnce({ pronto: false, motivo, motivo_testo: motivoTesto });
    apri();
    fireEvent.click(await screen.findByRole("button", { name: "Stampa promemoria caparra" }));

    expect(await screen.findByText(motivoTesto)).toBeTruthy();
    expect(document.querySelector("[data-promemoria-caparra]")).toBeNull();
  });

  it("legge soltanto il promemoria e lascia stampare il testo corretto", async () => {
    await apriPromemoria();
    expect(finte.promemoria).toHaveBeenCalledWith("p-1");
    expect(finte.registra).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Cosa è stato accordato"), { target: { value: "Testo corretto prima di stampare" } });
    for (const foglio of document.querySelectorAll("[data-foglio-promemoria]")) {
      expect(foglio.textContent).toMatch(/Testo corretto prima di stampare/);
    }
    fireEvent.click(screen.getByRole("button", { name: "Stampa" }));
    expect(window.print).toHaveBeenCalledTimes(1);
  });

  it("mostra l'errore della lettura senza inventare uno stato", async () => {
    finte.promemoria.mockRejectedValueOnce(new Error("rete non disponibile"));
    apri();
    fireEvent.click(await screen.findByRole("button", { name: "Stampa promemoria caparra" }));

    expect(await screen.findByText("rete non disponibile")).toBeTruthy();
    expect(document.querySelector("[data-promemoria-caparra]")).toBeNull();
  });
});

describe("testoCosaAccordato", () => {
  it("compone menu ed extra e gestisce quando uno dei due manca", () => {
    expect(testoCosaAccordato(DATI_PRONTI)).toBe("8 persone · Menu: Cena d'inverno · In più: 2 × Torta");
    expect(testoCosaAccordato({ persone: 2, menu: [{ nome: "Pranzo" }], extra: [] })).toBe("2 persone · Menu: Pranzo");
    expect(testoCosaAccordato({ persone: 2, menu: [], extra: [{ descrizione: "Fiori", quantita: 1 }] })).toBe("2 persone · In più: Fiori");
    expect(testoCosaAccordato({ persone: 1, menu: [], extra: [] })).toBe("1 persona");
  });
});
