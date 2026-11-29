import { readFileSync } from "node:fs";
import { render, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PrecontoModal from "../../src/pages/comande/PrecontoModal";

// Il preconto usa il calcolo vero del conto; il collegamento al database non
// serve per montare questa schermata e resta finto, come per tutte le prove
// di schermata.
vi.mock("../../src/lib/supabase", () => ({ supabase: {}, supabasePubblico: {} }));

const ORDINE = {
  table_label: "T7",
  coperti: 2,
  coperto_unit_price: 2.5,
  items: [
    {
      id: "riga-finta",
      quantity: 2,
      unit_price: 10,
      sent_at: "2026-11-29T19:30:00Z",
      voided_at: null,
      recipe: { name: "Pasta di prova" },
      sostituzioni: [],
    },
  ],
};

describe("il foglio del preconto con meno carta", () => {
  it("mostra la dicitura una sola volta in fondo e conserva i dati del conto", () => {
    const { container } = render(
      <PrecontoModal order={ORDINE} copertoPrice={3} onClose={vi.fn()} />
    );
    const foglio = container.querySelector(".ticket-preconto");
    const stampa = within(foglio);

    expect(foglio.firstElementChild.textContent).toBe("BORGO 58");
    const diciture = stampa.getAllByText("Documento non fiscale", { exact: true });
    expect(diciture).toHaveLength(1);
    expect(stampa.queryByText(/privo di valore ai fini IVA/i)).toBeNull();
    expect(stampa.queryByText("Il conto resta aperto.")).toBeNull();

    expect(stampa.getByText("Preconto T7 · 2 coperti")).toBeTruthy();
    expect(stampa.getByText("2× Pasta di prova")).toBeTruthy();
    expect(stampa.getByText(/2× Coperto/)).toBeTruthy();
    const totale = stampa.getByText("TOTALE");
    expect(stampa.getByText(/25,00/)).toBeTruthy();
    expect(totale.compareDocumentPosition(diciture[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("la dicitura in fondo ha la sua classe «piccola» e la regola di stampa esiste (non è scavalcata dalle altre)", () => {
    const { container } = render(
      <PrecontoModal order={ORDINE} copertoPrice={3} onClose={vi.fn()} />
    );
    const dicitura = within(container.querySelector(".ticket-preconto")).getByText("Documento non fiscale", { exact: true });
    expect(dicitura.className).toContain("nota-non-fiscale");

    const css = readFileSync("src/index.css", "utf8");
    const regola = css.match(/\.ticket-preconto \.nota-non-fiscale\s*\{\s*font-size:\s*(\d+(?:\.\d+)?)px;/);
    expect(regola).not.toBeNull();
    // Più piccola del resto del foglio (13 px) e dopo la regola generale (stessa specificità: vince l'ultima).
    expect(Number(regola[1])).toBeLessThan(13);
    expect(css.indexOf(".ticket-preconto .nota-non-fiscale")).toBeGreaterThan(css.indexOf(".ticket-preconto .testo-sala {"));
  });
});
