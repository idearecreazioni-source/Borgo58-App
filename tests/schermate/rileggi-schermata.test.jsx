// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useRileggiSchermata } from "../../src/lib/useRileggiSchermata";
import { avvisaDatiCambiati } from "../../src/lib/datiCambiati";

afterEach(cleanup);

describe("la schermata dopo un Sì a MEMO", () => {
  it("si rilegge da sola, ma se ci stavi scrivendo chiede prima", () => {
    const { result } = renderHook(() => useRileggiSchermata("/agenda"));
    act(() => avvisaDatiCambiati());
    expect(result.current.versione).toBe(1);
    expect(result.current.daAggiornare).toBe(false);

    act(() => result.current.segnaDigitato());
    act(() => avvisaDatiCambiati());
    expect(result.current.versione).toBe(1);
    expect(result.current.daAggiornare).toBe(true);

    act(() => result.current.aggiorna());
    expect(result.current.versione).toBe(2);
    expect(result.current.daAggiornare).toBe(false);
  });

  it("in Comande e in Detta avvisa soltanto", () => {
    for (const percorso of ["/comande", "/detta"]) {
      const { result, unmount } = renderHook(() => useRileggiSchermata(percorso));
      act(() => avvisaDatiCambiati());
      expect(result.current.versione).toBe(0);
      expect(result.current.daAggiornare).toBe(true);
      unmount();
    }
  });
});
