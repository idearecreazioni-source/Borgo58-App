import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import Moltiplicatore from "../../src/components/Moltiplicatore";
import { fattoreDa, scala } from "../../src/lib/calcoli/moltiplicatore";
import { ingredientiDiCucina, raggruppaPreparazioni } from "../../src/lib/calcoli/preparazioni";

vi.mock("../../src/lib/supabase", () => ({ supabase: {} }));

function Prova() {
  const [f, setF] = useState(1);
  return (
    <>
      <Moltiplicatore fattore={f} onFattore={setF} scelte={[{ id: "p", etichetta: "Porzioni", base: 10 }]} />
      <output>{scala(250, f)}</output>
    </>
  );
}

describe("moltiplicatore delle dosi", () => {
  it("da 10 a 30 porzioni triplica, lo dice, e si torna indietro", () => {
    render(<Prova />);
    fireEvent.click(screen.getByText("Moltiplica le dosi"));
    fireEvent.change(screen.getByLabelText("Quanto ne vuoi"), { target: { value: "30" } });
    expect(screen.getByRole("status").textContent).toBe("750");
    expect(screen.getByText("Dosi ×3")).toBeTruthy();
    fireEvent.click(screen.getByText("Torna a ×1"));
    expect(screen.getByRole("status").textContent).toBe("250");
    expect(screen.queryByText("Dosi ×3")).toBeNull();
  });

  it("un campo vuoto o sbagliato non cambia niente", () => {
    render(<Prova />);
    fireEvent.click(screen.getByText("Moltiplica le dosi"));
    fireEvent.change(screen.getByLabelText("Quanto ne vuoi"), { target: { value: "" } });
    expect(screen.getByRole("status").textContent).toBe("250");
    expect(fattoreDa("abc", 10)).toBeNull();
    expect(fattoreDa("5", null)).toBeNull();
    expect(fattoreDa("1.500", 750)).toBe(2);
    // Con lo zero davanti è un decimale, non cinquecento.
    expect(fattoreDa("0.500", 0.5)).toBe(1);
    // Le dosi piccole non diventano zero.
    expect(scala(0.005, 0.1)).toBe(0.0005);
    expect(ingredientiDiCucina([], [{ id: "z", nome: "Zafferano", quantita: 0.004, unita: "kg" }], 0.1)[0].quanto).toBe(
      "0,0004 kg"
    );
    expect(fattoreDa("1,5", 1)).toBe(1.5);
  });

  it("scala le dosi e lascia stare i q.b.", () => {
    const [sale, farina] = ingredientiDiCucina(
      [],
      [
        { id: "1", nome: "Sale", quanto_basta: true },
        { id: "2", nome: "Farina", quantita: 200, unita: "g" },
      ],
      2
    );
    expect(sale.quanto).toBe("q.b.");
    expect(farina.quanto).toBe("400 g");
    expect(raggruppaPreparazioni([{ component: { id: "f", name: "Fonduta" }, quantity: 80, unit: "g" }], [], 3)[0].usi).toEqual([
      "240 g",
    ]);
  });
});
