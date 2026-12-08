import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const chiama = vi.hoisted(() => vi.fn(async () => ({ risultato: { segnalazioni: [] } })));
vi.mock("../../src/lib/chiamaFunzione", () => ({ chiamaFunzione: (...a) => chiama(...a) }));
vi.mock("../../src/lib/supabase", () => ({ supabase: {}, supabasePubblico: {} }));
vi.mock("../../src/context/AuthContext", () => ({ useAuth: () => ({ isTitolare: true }) }));

const { default: PrecontoModal } = await import("../../src/pages/comande/PrecontoModal");

const riga = (extra) => ({ id: extra.id, quantity: 1, unit_price: 5, status: "inviato", sent_at: "2026-12-06T20:00:00Z", ...extra });

describe("Controlla il testo sul preconto", () => {
  it("manda solo le voci scritte a mano, non piatti né bevande di carta", async () => {
    const order = {
      table_label: "Tavolo 1",
      covers: 2,
      items: [
        riga({ id: "a", recipe_id: "r-1", recipe: { name: "Tonno" } }),
        riga({ id: "b", bar_item_id: "bar-1", free_text_name: "Nero d'Avola" }),
        riga({ id: "c", free_text_name: "Torta portata da fuori" }),
      ],
    };
    render(<PrecontoModal order={order} copertoPrice={2} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Controlla il testo" }));
    expect(await screen.findByText("MEMO non ha trovato errori.")).toBeTruthy();
    expect(chiama.mock.calls[0][1]).toEqual({ testi: ["Torta portata da fuori"] });
  });
});
