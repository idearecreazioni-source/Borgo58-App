import { readFileSync } from "node:fs";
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
const { testoCosaAccordato } = await import("../../src/pages/calendario/testoCosaAccordato");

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

describe("promemoria caparra: le due stampe non si mescolano", () => {
  it("🔴 con il promemoria aperto, «Prepara il foglio» stampa il preventivo, non il promemoria", async () => {
    await apriPromemoria();
    finte.registra.mockResolvedValue({});
    let classeDuranteStampa = null;
    window.print.mockImplementation(() => {
      classeDuranteStampa = document.body.classList.contains("stampa-promemoria-attiva");
    });

    fireEvent.click(screen.getByRole("button", { name: "Prepara il foglio" }));
    await waitFor(() => expect(window.print).toHaveBeenCalledTimes(1));

    expect(finte.registra).toHaveBeenCalledTimes(1);
    expect(classeDuranteStampa).toBe(false);
  });

  it("«Stampa» mette la classe sul body SOLO durante la stampa, e poi la toglie", async () => {
    await apriPromemoria();
    let classeDuranteStampa = null;
    window.print.mockImplementation(() => {
      classeDuranteStampa = document.body.classList.contains("stampa-promemoria-attiva");
    });

    fireEvent.click(screen.getByRole("button", { name: "Stampa" }));

    expect(classeDuranteStampa).toBe(true);
    expect(document.body.classList.contains("stampa-promemoria-attiva")).toBe(false);
  });

  it("i due fogli stanno fuori dalla pagina (portale sul body), non dentro l'applicazione", async () => {
    await apriPromemoria();
    const blocco = document.querySelector(".stampa-promemoria");
    expect(blocco.parentElement).toBe(document.body);
    expect(blocco.querySelectorAll("[data-foglio-promemoria]")).toHaveLength(2);
  });

  it("«Chiudi» toglie l'anteprima e i fogli", async () => {
    await apriPromemoria();
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    expect(document.querySelector("[data-promemoria-caparra]")).toBeNull();
    expect(document.querySelector(".stampa-promemoria")).toBeNull();
  });

  it("«Stampato il» è la data del momento della stampa, e il testo a capo si conserva", async () => {
    await apriPromemoria();
    fireEvent.change(screen.getByLabelText("Cosa è stato accordato"), { target: { value: "riga uno\nriga due" } });
    fireEvent.click(screen.getByRole("button", { name: "Stampa" }));
    expect(document.querySelector("[data-foglio-promemoria]").textContent).toMatch(/Stampato il \d/);
    expect(document.querySelector(".testo-accordato-stampa").textContent).toBe("riga uno\nriga due");
  });
});

describe("promemoria caparra: le regole di stampa", () => {
  const css = readFileSync("src/index.css", "utf8");
  // Le regole senza i commenti (che spiegano proprio cosa NON si fa).
  const blocco = css
    .slice(css.indexOf("/* IL PROMEMORIA CAPARRA"), css.indexOf("/* ----", css.indexOf("/* IL PROMEMORIA CAPARRA")))
    .replace(/\/\*[\s\S]*?\*\//g, "");

  it("🔴 con la classe, l'applicazione sparisce con display:none (non resta nel layout a fare pagine bianche)", () => {
    expect(blocco).toMatch(/body\.stampa-promemoria-attiva > #root\s*\{\s*display:\s*none !important;/);
    expect(blocco).not.toMatch(/visibility:\s*hidden/);
  });

  it("senza la classe il promemoria non si vede mai, nemmeno nella stampa normale", () => {
    expect(blocco).toMatch(/\.stampa-promemoria\s*\{\s*display:\s*none;/);
    expect(blocco).toMatch(/body\.stampa-promemoria-attiva \.stampa-promemoria\s*\{\s*display:\s*block;/);
  });

  it("i fogli sono nel flusso (niente position:absolute) e più bassi dell'area utile: due fogli = due pagine", () => {
    expect(blocco).not.toMatch(/position:\s*absolute/);
    const alto = Number(blocco.match(/\.foglio-promemoria\s*\{[^}]*min-height:\s*(\d+)mm/)[1]);
    expect(alto).toBeLessThanOrEqual(250);
    expect(blocco).toMatch(/break-after:\s*page/);
  });
});

describe("promemoria caparra: la funzione del database ha la sua porta", () => {
  it("promemoria_caparra è chiamata da src/lib/api/preventivi.js e non è più dichiarata «senza porta»", () => {
    expect(readFileSync("src/lib/api/preventivi.js", "utf8")).toContain('"promemoria_caparra"');
    expect(readFileSync("tests/app/orfane.js", "utf8")).not.toMatch(/promemoria_caparra:\s*\{/);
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
