import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// «CHIUDI, PAGAMENTO IN SEGUITO» IN SALA — 30/11/2026
// Il pulsante nuovo del modale di chiusura: chiude senza incasso, il nome e' facoltativo, la fattura promessa si segna
// PRIMA (dopo, lo staff non vede piu' il conto) e NIENTE scontrino parte: un conto da incassare non puo' averlo.

vi.mock("../../src/lib/supabase", () => ({ supabase: { from: vi.fn() }, supabasePubblico: {} }));

const spie = vi.hoisted(() => ({ fiscalizza: [], documento: [], inSeguito: [], pagate: [], ordine: [] }));

vi.mock("../../src/context/AuthContext", () => ({ useAuth: () => ({ isTitolare: false }) }));
vi.mock("../../src/lib/api/orders", async (vero) => ({
  ...(await vero()),
  cancelOrder: vi.fn(),
  closeOrderAsDiscountGift: vi.fn(),
  caparraDelConto: vi.fn(async () => null),
  closeOrderPaid: vi.fn(async (...a) => {
    spie.pagate.push(a);
    return {};
  }),
  chiudiPagamentoInSeguito: vi.fn(async (...a) => {
    spie.inSeguito.push(a);
    spie.ordine.push("chiusura");
    return null;
  }),
  setDocumentoFiscale: vi.fn(async (...a) => {
    spie.documento.push(a);
    spie.ordine.push("documento");
    return {};
  }),
}));
vi.mock("../../src/lib/fiscalizzazione", () => ({
  fiscalizzaConto: vi.fn(async (...a) => {
    spie.fiscalizza.push(a);
    return {};
  }),
}));
vi.mock("../../src/lib/api/cash", () => ({ listCausali: vi.fn(async () => []) }));
vi.mock("../../src/lib/giornataOperativa", () => ({ serataCorrente: vi.fn(async () => "2026-11-30") }));

const { default: CloseOrderModal } = await import("../../src/pages/comande/CloseOrderModal");

const conto = {
  id: "o1",
  table_label: "T3",
  covers: 2,
  items: [{ id: "i1", quantity: 1, unit_price: 40, recipe: { name: "Sugo di cozze" } }],
};

const apri = (onDone = () => {}) =>
  render(
    <MemoryRouter>
      <CloseOrderModal order={conto} copertoPrice={0} onClose={() => {}} onDone={onDone} />
    </MemoryRouter>
  );

const pulsante = (testo) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === testo);

describe("Chiudi, pagamento in seguito", () => {
  beforeEach(() => {
    Object.keys(spie).forEach((k) => (spie[k] = []));
  });

  it("c'e' il pulsante, e porta a una spiegazione che dice «nessun incasso»", async () => {
    apri();
    await waitFor(() => expect(pulsante("Chiudi, pagamento in seguito")).toBeTruthy());
    fireEvent.click(pulsante("Chiudi, pagamento in seguito"));
    expect(document.body.textContent).toContain("nessun incasso");
    expect(document.body.textContent).toContain("da incassare");
  });

  it("🔴 conferma: chiude «in seguito» col nome, NON incassa e NON manda nessuno scontrino", async () => {
    const onDone = vi.fn();
    apri(onDone);
    await waitFor(() => expect(pulsante("Chiudi, pagamento in seguito")).toBeTruthy());
    fireEvent.click(pulsante("Chiudi, pagamento in seguito"));
    fireEvent.change(document.querySelector('input[aria-label="Chi pagherà dopo (facoltativo)"]'), {
      target: { value: "Rossi" },
    });
    fireEvent.click(pulsante("Conferma: pagherà dopo"));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(spie.inSeguito).toEqual([["o1", "Rossi"]]);
    expect(spie.pagate).toEqual([]);
    expect(spie.fiscalizza).toEqual([]);
  });

  it("il nome e' facoltativo: si conferma anche senza", async () => {
    const onDone = vi.fn();
    apri(onDone);
    await waitFor(() => expect(pulsante("Chiudi, pagamento in seguito")).toBeTruthy());
    fireEvent.click(pulsante("Chiudi, pagamento in seguito"));
    fireEvent.click(pulsante("Conferma: pagherà dopo"));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(spie.inSeguito).toEqual([["o1", ""]]);
  });

  it("🔴 con «il cliente vuole fattura» la fattura promessa si segna PRIMA della chiusura", async () => {
    const onDone = vi.fn();
    apri(onDone);
    await waitFor(() => expect(pulsante("Chiudi, pagamento in seguito")).toBeTruthy());
    const spunta = [...document.querySelectorAll('input[type="checkbox"]')].find((c) =>
      c.closest("label")?.textContent.includes("vuole fattura")
    );
    fireEvent.click(spunta);
    fireEvent.click(pulsante("Chiudi, pagamento in seguito"));
    fireEvent.click(pulsante("Conferma: pagherà dopo"));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(spie.ordine).toEqual(["documento", "chiusura"]);
    expect(spie.documento[0][1]).toMatchObject({ tipo: "fattura_da_emettere" });
    expect(spie.fiscalizza).toEqual([]);
  });

  it("se la chiusura fallisce lo dice e non chiude la finestra", async () => {
    const { chiudiPagamentoInSeguito } = await import("../../src/lib/api/orders");
    chiudiPagamentoInSeguito.mockRejectedValueOnce(new Error("Questo conto è già stato chiuso"));
    const onDone = vi.fn();
    apri(onDone);
    await waitFor(() => expect(pulsante("Chiudi, pagamento in seguito")).toBeTruthy());
    fireEvent.click(pulsante("Chiudi, pagamento in seguito"));
    fireEvent.click(pulsante("Conferma: pagherà dopo"));
    await waitFor(() => expect(document.body.textContent).toContain("già stato chiuso"));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("🔴 se la fattura promessa non si scrive NON chiude: il tavolo resta aperto e si riprova", async () => {
    const { setDocumentoFiscale } = await import("../../src/lib/api/orders");
    setDocumentoFiscale.mockRejectedValueOnce(new Error("scrittura rifiutata"));
    const onDone = vi.fn();
    apri(onDone);
    await waitFor(() => expect(pulsante("Chiudi, pagamento in seguito")).toBeTruthy());
    const spunta = [...document.querySelectorAll('input[type="checkbox"]')].find((c) =>
      c.closest("label")?.textContent.includes("vuole fattura")
    );
    fireEvent.click(spunta);
    fireEvent.click(pulsante("Chiudi, pagamento in seguito"));
    fireEvent.click(pulsante("Conferma: pagherà dopo"));
    await waitFor(() => expect(document.body.textContent).toContain("scrittura rifiutata"));
    expect(spie.inSeguito).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });
});
