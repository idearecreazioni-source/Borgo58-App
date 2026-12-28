import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({
  listAppunti: vi.fn(async () => [{ id: "a", tipo: "dubbio", il: "2026-12-28", testo: "troppo sale?" }]),
  aggiungiAppunto: vi.fn(async () => {}),
  togliAppunto: vi.fn(async () => {}),
}));
vi.mock("../../src/lib/api/appuntiRicetta", () => api);
import AppuntiRicetta from "../../src/components/AppuntiRicetta";

afterEach(cleanup);

describe("gli appunti del titolare", () => {
  it("nella scheda da leggere stanno chiusi finché non si tocca", async () => {
    const { container } = render(<AppuntiRicetta recipeId="r" />);
    const bottone = await screen.findByText("Appunti del titolare");
    expect(container.textContent).not.toContain("troppo sale");
    fireEvent.click(bottone);
    expect(container.textContent).toContain("troppo sale");
  });

  it("per togliere servono due tocchi", async () => {
    render(<AppuntiRicetta recipeId="r" modificabile />);
    fireEvent.click(await screen.findByLabelText("Togli: troppo sale?"));
    expect(api.togliAppunto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Confermi di togliere: troppo sale?"));
    await waitFor(() => expect(api.togliAppunto).toHaveBeenCalledWith("a"));
  });
});
