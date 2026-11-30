import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// «FATTURA DA EMETTERE» IN /comande/scontrini — 29/11/2026
// Un conto chiuso con documento_fiscale = 'fattura_da_emettere' (fattura promessa al cliente, ancora da fare)
// non deve dire «Ancora senza scontrino»: quella frase è per i conti che aspettano lo scontrino.
// Si guarda il testo DISEGNATO. Il pulsante del titolare non cambia: lo dice l'ultima prova (il caso dello staff non è toccato da questa modifica).

const conti = vi.hoisted(() => ({ righe: [] }));

vi.mock("../../src/lib/supabase", () => ({
  supabase: {
    from: () => {
      const q = {
        select: () => q,
        in: () => q,
        gte: () => q,
        or: () => q,
        order: () => q,
        limit: () => Promise.resolve({ data: conti.righe, error: null }),
      };
      return q;
    },
  },
}));
vi.mock("../../src/lib/giornataOperativa", () => ({ serataCorrente: () => Promise.resolve("2026-11-29") }));
vi.mock("../../src/lib/api/orders", () => ({ segnalaScontrinoNonUscito: vi.fn() }));
vi.mock("../../src/context/AuthContext", () => ({ useAuth: () => ({ isTitolare: true }) }));

import Scontrini from "../../src/pages/comande/Scontrini.jsx";

const riga = (id, etichetta, documento_fiscale, documento_numero = null) => ({
  id,
  table_label: etichetta,
  closed_at: "2026-11-29T20:00:00",
  documento_fiscale,
  documento_numero,
  coperti: 2,
});

const disegna = async (righe) => {
  conti.righe = righe;
  render(
    <MemoryRouter>
      <Scontrini />
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByText(righe[0].table_label)).toBeTruthy());
  return (nome) => screen.getByText(nome).closest(".tocco-riga");
};

describe("Scontrini: la dicitura del conto con fattura promessa", () => {
  beforeEach(() => {
    conti.righe = [];
  });

  it("🔴 un conto con la fattura da emettere dice «Fattura da emettere», non «Ancora senza scontrino»", async () => {
    const riga_ = await disegna([riga("1", "Tavolo 1", "fattura_da_emettere")]);
    const t = riga_("Tavolo 1").textContent;
    expect(t).toContain("Fattura da emettere");
    expect(t).not.toContain("Ancora senza scontrino");
  });

  it("un conto senza documento continua a dire «Ancora senza scontrino»", async () => {
    const riga_ = await disegna([riga("2", "Tavolo 2", null)]);
    expect(riga_("Tavolo 2").textContent).toContain("Ancora senza scontrino");
    expect(riga_("Tavolo 2").textContent).not.toContain("Fattura da emettere");
  });

  it("scontrino e fattura emessi dicono quello che sono, col numero", async () => {
    const trova = await disegna([riga("3", "Tavolo 3", "scontrino", "12"), riga("4", "Tavolo 4", "fattura", "7")]);
    expect(trova("Tavolo 3").textContent).toContain("Scontrino n. 12");
    expect(trova("Tavolo 4").textContent).toContain("Fattura n. 7");
  });

  it("niente cambia nei pulsanti: «Non è uscito» c'è per la fattura da emettere (titolare) e non per la fattura emessa", async () => {
    const trova = await disegna([riga("5", "Tavolo 5", "fattura_da_emettere"), riga("6", "Tavolo 6", "fattura", "9")]);
    expect(trova("Tavolo 5").textContent).toContain("Non è uscito");
    expect(trova("Tavolo 6").textContent).not.toContain("Non è uscito");
  });
});
