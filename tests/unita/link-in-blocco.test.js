import { describe, expect, it } from "vitest";
import { chiaveLink, estraiLink, separaGiaImportati } from "../../src/lib/calcoli/linkInBlocco";

describe("i link di Clove incollati insieme", () => {
  it("li trova in mezzo ad altro testo, senza doppioni e senza punteggiatura in coda", () => {
    const testo = [
      "Link Clove",
      "Pane: https://clove.kitchen/recipes/abc123.",
      "(www.clove.kitchen/recipes/abc123/) e http://clove.kitchen/recipes/def#top",
      "https://esempio.it/ricetta finto-clove.kitchen/x clove.kitchen/",
    ].join("\n");
    expect(estraiLink(testo).map((l) => l.chiave)).toEqual([
      "clove.kitchen/recipes/abc123",
      "clove.kitchen/recipes/def#top".replace("#top", ""),
    ]);
  });

  it("quelli già fra le bozze non si rileggono", () => {
    const link = estraiLink("clove.kitchen/recipes/a clove.kitchen/recipes/b");
    const { nuovi, giaImportati } = separaGiaImportati(link, [
      { origine_riferimento: "https://www.clove.kitchen/recipes/a/" },
      { origine_riferimento: null },
    ]);
    expect(giaImportati).toHaveLength(1);
    expect(nuovi.map((l) => l.chiave)).toEqual(["clove.kitchen/recipes/b"]);
  });

  it("parametri e http non fanno un link diverso", () => {
    const link = estraiLink("http://clove.kitchen/recipes/a?utm_source=share clove.kitchen/recipes/a**");
    expect(link).toEqual([{ url: "https://clove.kitchen/recipes/a?utm_source=share", chiave: "clove.kitchen/recipes/a" }]);
  });

  it("un testo che non è un indirizzo non ha chiave", () => {
    expect(chiaveLink("")).toBeNull();
    expect(chiaveLink("due parole")).toBeNull();
  });
});
