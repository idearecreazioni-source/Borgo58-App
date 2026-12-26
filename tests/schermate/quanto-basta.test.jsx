import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TastoQb from "../../src/components/TastoQb";

describe("il tasto «q.b.»", () => {
  it("dice se è acceso e al tocco chiede il contrario", () => {
    const onCambia = vi.fn();
    render(<TastoQb attivo={false} nome="Sale" onCambia={onCambia} />);
    const tasto = screen.getByRole("button", { name: "Quanto basta per Sale" });
    expect(tasto.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(tasto);
    expect(onCambia).toHaveBeenCalledWith(true);
  });
});
