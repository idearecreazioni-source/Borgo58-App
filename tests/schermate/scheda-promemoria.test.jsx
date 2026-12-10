import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const crea = vi.hoisted(() => vi.fn());
vi.mock("../../src/lib/api/tasks", () => ({ createTask: (...a) => crea(...a) }));

const { default: SchedaPromemoria } = await import("../../src/components/SchedaPromemoria");
const PROPOSTA = { tipo: "promemoria", titolo: "Chiamare il fornitore", data: "2026-12-11", ora: "09:30" };

describe("scheda del promemoria proposto da MEMO", () => {
  beforeEach(() => crea.mockReset());

  it("mostra cosa verrebbe scritto e NON scrive finché non si preme Sì", () => {
    render(<SchedaPromemoria proposta={PROPOSTA} />);
    expect(screen.getByText("Chiamare il fornitore")).toBeTruthy();
    expect(screen.getByText(/venerdì 11 dicembre 2026, ore 09:30/)).toBeTruthy();
    expect(crea).not.toHaveBeenCalled();
  });

  it("Sì scrive una volta sola, anche con due tocchi di fila", async () => {
    crea.mockResolvedValue({ id: "t1" });
    render(<SchedaPromemoria proposta={PROPOSTA} />);
    const si = screen.getByRole("button", { name: "Sì, scrivilo" });
    fireEvent.click(si);
    fireEvent.click(si);
    expect(await screen.findByText("Scritto in Agenda.")).toBeTruthy();
    expect(crea).toHaveBeenCalledTimes(1);
    expect(crea).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Chiamare il fornitore", due_date: "2026-12-11", due_time: "09:30", origine_modulo: "chat_memo" }),
    );
  });

  it("No non scrive niente; se la scrittura fallisce lo dice e si può riprovare", async () => {
    render(<SchedaPromemoria proposta={PROPOSTA} />);
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(await screen.findByText(/scheda scartata/)).toBeTruthy();
    expect(crea).not.toHaveBeenCalled();

    crea.mockRejectedValueOnce(new Error("rete"));
    render(<SchedaPromemoria proposta={PROPOSTA} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Sì, scrivilo" })[0]);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Scritto in Agenda.")).toBeNull();
    crea.mockResolvedValue({ id: "t2" });
    fireEvent.click(screen.getByRole("button", { name: "Sì, scrivilo" }));
    await waitFor(() => expect(screen.getByText("Scritto in Agenda.")).toBeTruthy());
  });
});
