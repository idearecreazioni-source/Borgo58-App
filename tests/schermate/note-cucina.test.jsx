import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CampiNoteCucina, NoteCucina } from "../../src/components/NoteCucina";

afterEach(cleanup);

describe("le note di cucina", () => {
  it("si leggono solo quelle scritte", () => {
    const { container } = render(<NoteCucina ricetta={{ conservazione: "0-4 °C", buste: "  ", peso_porzione_g: 75.5 }} />);
    expect(container.textContent).toBe("Peso a porzione75,5 gConservazione0-4 °C");
  });

  it("senza niente non disegna niente", () => {
    const { container } = render(<NoteCucina ricetta={{}} />);
    expect(container.textContent).toBe("");
  });

  it("il peso scritto male si rifiuta e non si salva; con la virgola vale", () => {
    const onSalva = vi.fn();
    render(<CampiNoteCucina ricetta={{}} diPreparazione={false} onSalva={onSalva} />);
    const campo = screen.getByLabelText("Peso a porzione, in grammi");
    fireEvent.change(campo, { target: { value: "boh" } });
    fireEvent.blur(campo);
    expect(screen.getByRole("alert").textContent).toContain("grammi");
    expect(onSalva).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: "75,5" } });
    fireEvent.blur(campo);
    expect(onSalva).toHaveBeenCalledWith({ peso_porzione_g: 75.5 });
  });
});
