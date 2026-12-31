import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NoteCucina } from "../../src/components/NoteCucina";
import { CampiConservazione } from "../../src/components/Conservazione";
import { TabellaConservazione } from "../../src/components/TabellaConservazione";
import { gradiDopo, haConservazione } from "../../src/lib/calcoli/conservazione";

afterEach(cleanup);

const gradi = {
  positivo: { stato: "si", durata: "24 ore", come: "In un contenitore chiuso." },
  ambiente: { stato: "no", perche: "si altera" },
};

describe("la conservazione a tre temperature", () => {
  it("sì con durata e modo, no col motivo, e il resto «non detto»", () => {
    const { container } = render(<NoteCucina ricetta={{ conservazione_gradi: gradi, conservazione: "scritta prima" }} />);
    expect(container.textContent).toContain("24 ore. In un contenitore chiuso.");
    expect(container.textContent).toContain("No: si altera");
    expect(container.textContent).toContain("non detto");
    // Il testo di prima resta, col suo nome.
    expect(container.textContent).toContain("Nota sulla conservazionescritta prima");
  });

  it("il piatto può dire solo che si fa al momento", () => {
    const { container } = render(<NoteCucina ricetta={{ conservazione_gradi: { momento: "Si fa al momento." } }} />);
    expect(container.textContent).toBe("ConservazioneSi fa al momento.");
  });

  it("una tabella sola per tutte le parti", () => {
    render(
      <TabellaConservazione
        parti={[
          { id: "a", nome: "Succo", ricetta: { conservazione_gradi: gradi, rigenerazione: "Scongela." } },
          { id: "b", nome: "Piatto", ricetta: { conservazione: "solo testo" } },
        ]}
      />
    );
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("rowheader", { name: /Piatto/ }).textContent).toBe("Piattosolo testo");
    expect(haConservazione({})).toBe(false);
  });

  it("quello che resta vuoto sparisce, e tutto vuoto torna niente", () => {
    expect(gradiDopo(null, "positivo", { stato: "si" })).toEqual({ positivo: { stato: "si" } });
    expect(gradiDopo({ positivo: { stato: "si" } }, "positivo", { stato: "" })).toBeNull();
    expect(gradiDopo(gradi, "momento", "  ")).toEqual(gradi);
  });

  it("«non detto» e il cambio fra sì e no non lasciano uscire il testo dell'altra scelta", () => {
    const si = { stato: "si", durata: "3 giorni", come: "chiuso" };
    for (const stato of ["", "no"]) {
      const { container } = render(<NoteCucina ricetta={{ conservazione_gradi: gradiDopo({ positivo: si, ambiente: { stato: "no" } }, "positivo", { stato }) }} />);
      expect(container.textContent).not.toContain("3 giorni");
      expect(container.textContent).not.toContain("chiuso");
      cleanup();
    }
  });

  it("si salva l'oggetto intero senza perdere le altre temperature; se non riesce lo dice", async () => {
    const onSalva = vi.fn(async () => {});
    render(<CampiConservazione ricetta={{ conservazione_gradi: gradi }} diPreparazione onSalva={onSalva} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Negativo, −18 °C" }), { target: { value: "no" } });
    expect(onSalva).toHaveBeenCalledWith({ conservazione_gradi: { ...gradi, negativo: { stato: "no" } } });
    onSalva.mockRejectedValueOnce(new Error("rete"));
    fireEvent.change(screen.getByRole("combobox", { name: "Negativo, −18 °C" }), { target: { value: "si" } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("rete"));
  });
});
