// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const decidi = vi.fn();
vi.mock("../../src/lib/api/chatMemo", () => ({ decidiPropostaMemo: (...a) => decidi(...a) }));
const { default: SchedaModificaMemo } = await import("../../src/components/SchedaModificaMemo");

const proposta = {
  id: "p1",
  scheda: { tipo: "modifica", diretta: true, spiegazione: "La serata passa alle 21", dettagli: [{ riga: "«Serata»", cambia: { ora: { prima: "20:30", dopo: "21:00" } } }] },
};

afterEach(() => {
  cleanup();
  decidi.mockReset();
});

describe("la scheda di una modifica di MEMO", () => {
  it("mostra prima e dopo, avvisa se è diretta e col Sì manda solo il numero", async () => {
    decidi.mockResolvedValue({ stato: "eseguita", frase: "Fatto: La serata passa alle 21" });
    render(<SchedaModificaMemo proposta={proposta} />);
    expect(screen.getByText("«Serata» — ora: 20:30 → 21:00")).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("Scrittura diretta");
    expect(decidi).not.toHaveBeenCalled();
    const si = screen.getByRole("button", { name: "Sì, fallo" });
    fireEvent.click(si);
    fireEvent.click(si);
    expect(await screen.findByText("Fatto: La serata passa alle 21")).toBeTruthy();
    expect(decidi.mock.calls).toEqual([["p1", true]]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("se la rete cade lo dice e lascia riprovare", async () => {
    decidi.mockRejectedValueOnce(new Error("Non so se è arrivato. Ripremi: non si esegue due volte."));
    render(<SchedaModificaMemo proposta={proposta} />);
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ripremi");
    expect(screen.getByRole("button", { name: "No" }).disabled).toBe(false);
  });
});
