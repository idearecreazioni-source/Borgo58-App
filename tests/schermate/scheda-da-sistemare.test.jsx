import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const annota = vi.fn();
vi.mock("../../src/lib/api/daSistemare", () => ({ annotaDaSistemare: (x) => annota(x) }));
const { default: SchedaDaSistemare } = await import("../../src/components/SchedaDaSistemare");

const PROPOSTA = { tipo: "da_sistemare", testo: "Cemento ritirato, da segnare" };
const si = () => screen.getByRole("button", { name: "Sì, mettilo" });

describe("scheda «Da sistemare» di MEMO", () => {
  beforeEach(() => {
    annota.mockReset();
  });

  it("non scrive finché non si preme Sì; due tocchi scrivono una volta", async () => {
    annota.mockResolvedValue("id");
    render(<SchedaDaSistemare proposta={PROPOSTA} />);
    expect(annota).not.toHaveBeenCalled();
    fireEvent.click(si());
    fireEvent.click(screen.getByRole("button", { name: "Sì, mettilo" }));
    expect(await screen.findByText("Messo in «Da sistemare».")).toBeTruthy();
    expect(annota).toHaveBeenCalledTimes(1);
  });

  it("se fallisce lo dice, e «Riprova» usa la stessa chiave", async () => {
    annota.mockRejectedValueOnce(new Error("rete")).mockResolvedValue("id");
    render(<SchedaDaSistemare proposta={PROPOSTA} />);
    fireEvent.click(si());
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(si());
    expect(await screen.findByText("Messo in «Da sistemare».")).toBeTruthy();
    expect(annota.mock.calls[0][0].chiave).toBe(annota.mock.calls[1][0].chiave);
  });

  it("avvisa le pagine aperte dopo il salvataggio", async () => {
    annota.mockResolvedValue("id");
    const avviso = vi.fn();
    window.addEventListener("b58:da-sistemare-cambiato", avviso);
    render(<SchedaDaSistemare proposta={PROPOSTA} />);
    fireEvent.click(si());
    await screen.findByText("Messo in «Da sistemare».");
    expect(avviso).toHaveBeenCalledTimes(1);
    window.removeEventListener("b58:da-sistemare-cambiato", avviso);
  });

  it("se era già stato salvato e poi chiuso non invita a riprovare", async () => {
    annota.mockRejectedValue(new Error("Questo promemoria era già stato salvato e poi chiuso."));
    render(<SchedaDaSistemare proposta={PROPOSTA} />);
    fireEvent.click(si());
    expect(await screen.findByText(/poi chiuso/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("con No non scrive niente", () => {
    render(<SchedaDaSistemare proposta={PROPOSTA} />);
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(annota).not.toHaveBeenCalled();
    expect(screen.getByText("Non scritto: scheda scartata.")).toBeTruthy();
  });
});
