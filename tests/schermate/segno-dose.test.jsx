import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CampiDose, SegniDose } from "../../src/components/SegnoDose";

afterEach(cleanup);

describe("il segno della dose", () => {
  it("si legge: provenienza, «da provare» e dose originale insieme", () => {
    const { container } = render(
      <SegniDose riga={{ dose_origine: "proposto", da_provare: true, dose_originale: "2 cucchiai" }} />
    );
    expect(container.textContent).toBe("Proposto · Da provare · in origine: 2 cucchiai");
  });

  it("senza segni non disegna niente", () => {
    const { container } = render(<SegniDose riga={{ dose_origine: null, da_provare: false }} />);
    expect(container.textContent).toBe("");
  });

  it("le caselle stanno chiuse, e ogni gesto salva solo il suo campo", () => {
    const onSalva = vi.fn();
    render(<CampiDose riga={{ da_provare: false }} nome="amido" onSalva={onSalva} />);
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.click(screen.getByLabelText("Segno della dose di amido"));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "convertito" } });
    fireEvent.click(screen.getByText("Da provare"));
    expect(onSalva.mock.calls).toEqual([[{ dose_origine: "convertito" }], [{ da_provare: true }]]);
  });
});
