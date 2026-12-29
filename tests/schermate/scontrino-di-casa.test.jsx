import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const finte = vi.hoisted(() => ({ colloca: vi.fn(), elimina: vi.fn(), categoria: vi.fn(), carta: vi.fn() }));
vi.mock("../../src/lib/api/entities", () => ({ getEntities: async () => ({ srls: { id: "casa" } }) }));
vi.mock("../../src/lib/api/contiDiCasa", () => ({ idCategoria: finte.categoria, segnaPagataConCarta: finte.carta }));
vi.mock("../../src/lib/api/speseDaCollocare", () => ({
  collocaSpesa: finte.colloca,
  eliminaSpesa: finte.elimina,
  togliFotoSpesa: vi.fn(),
}));

import RigaScontrino from "../../src/pages/casa/RigaScontrino";

const spesa = { id: "s1", importo: 11.13, data: "2026-12-28", controparte: "Negozio", creata_il: "2026-12-28" };
const premi = (nome) => fireEvent.click(screen.getByRole("button", { name: nome }));
const apri = (props = {}) =>
  render(
    <ul>
      <RigaScontrino spesa={spesa} onCollocata={vi.fn()} onTolta={vi.fn()} {...props} />
    </ul>,
  );

describe("Scontrino di casa", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("senza categoria non registra e lo dice", () => {
    apri();
    premi("Pagato in contanti: registra");
    expect(screen.getByRole("alert").textContent).toContain("la categoria");
    expect(finte.colloca).not.toHaveBeenCalled();
  });

  it("registra in contanti con la categoria scelta", async () => {
    finte.categoria.mockResolvedValue("c1");
    finte.colloca.mockResolvedValue({});
    const onCollocata = vi.fn();
    apri({ onCollocata });
    premi("Spesa");
    premi("Pagato in contanti: registra");
    await waitFor(() => expect(onCollocata).toHaveBeenCalledWith("s1", "prima_nota", null, null));
    expect(finte.colloca.mock.calls[0][2]).toMatchObject({ importo: "11.13", mezzo: "cassa", causale_id: "c1", conto_id: null });
  });

  it("con la carta c/c segna la spesa appena registrata", async () => {
    finte.categoria.mockResolvedValue("c1");
    finte.colloca.mockResolvedValue({ movimento_id: "m1" });
    const onCollocata = vi.fn();
    apri({ onCollocata });
    premi("Spesa");
    premi("Pagato con carta c/c: registra");
    await waitFor(() => expect(onCollocata).toHaveBeenCalled());
    expect(finte.carta).toHaveBeenCalledWith("m1", { entityId: "casa", importo: "11.13", data: "2026-12-28" });
  });

  it("senza data sullo scontrino vale il giorno della foto", () => {
    apri({ spesa: { ...spesa, data: null, creata_il: "2026-12-20T10:00:00Z" } });
    expect(screen.getByLabelText("Giorno").value).toBe("2026-12-20");
  });

  it("«Non registrare» chiede conferma e poi toglie", async () => {
    finte.elimina.mockResolvedValue({});
    const onTolta = vi.fn();
    apri({ onTolta });
    premi("Non registrare");
    expect(finte.elimina).not.toHaveBeenCalled();
    premi("Sì, toglilo");
    await waitFor(() => expect(onTolta).toHaveBeenCalledWith("s1", {}));
  });
});
