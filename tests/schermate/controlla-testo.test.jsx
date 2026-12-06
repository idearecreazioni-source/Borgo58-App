import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const chiama = vi.hoisted(() => vi.fn());
vi.mock("../../src/lib/chiamaFunzione", () => ({ chiamaFunzione: (...a) => chiama(...a) }));

const { default: ControllaTesto } = await import("../../src/components/ControllaTesto");
const premi = () => fireEvent.click(screen.getByRole("button", { name: "Controlla il testo" }));

describe("pulsante Controlla il testo", () => {
  beforeEach(() => chiama.mockReset());

  it("senza testo non c'è il pulsante", () => {
    render(<ControllaTesto testi={["", null]} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("manda solo i testi e mostra la correzione proposta; se il testo cambia, l'esito sparisce", async () => {
    chiama.mockResolvedValue({ risultato: { segnalazioni: [{ sbagliato: "torta e", proposta: "torta è", motivo: "accento" }] } });
    const vista = render(<ControllaTesto testi={["La torta e pronta"]} />);
    premi();
    expect(await screen.findByText("«torta è»")).toBeTruthy();
    expect(chiama).toHaveBeenCalledWith("controlla-testo", { testi: ["La torta e pronta"] }, "controllare il testo");
    vista.rerender(<ControllaTesto testi={["La torta è pronta"]} />);
    expect(screen.queryByText("«torta è»")).toBeNull();
  });

  it("dice quando non trova errori, e non lo dice se MEMO non risponde", async () => {
    chiama.mockResolvedValue({ risultato: { segnalazioni: [] } });
    render(<ControllaTesto testi={["Fiori"]} />);
    premi();
    expect(await screen.findByText("MEMO non ha trovato errori.")).toBeTruthy();
    chiama.mockResolvedValue({});
    premi();
    expect(await screen.findByText(/non è stato controllato/)).toBeTruthy();
    expect(screen.queryByText("MEMO non ha trovato errori.")).toBeNull();
  });
});
