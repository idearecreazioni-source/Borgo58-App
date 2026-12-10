import { describe, expect, it } from "vitest";
import PostalMime from "postal-mime";
import { apriMessaggio, eMessaggioAllegato, eRicevutaDelGestore } from "../../supabase/functions/_shared/eml.js";

// Messaggi FINTI: nessun dato vero entra nel repository.
const b64 = (s) => Buffer.from(s).toString("base64");
const messaggio = (parti, testo = "Buongiorno") => [
  "From: sdi01@pec.fatturapa.it", "To: prova@example.org", "Subject: Invio File 1",
  'Content-Type: multipart/mixed; boundary="b' + parti.length + testo.length + '"', "",
  ...[`Content-Type: text/plain\r\n\r\n${testo}`, ...parti].flatMap((p) => [`--b${parti.length}${testo.length}`, p]),
  `--b${parti.length}${testo.length}--`, "",
].join("\r\n");
const file = (nome, tipo, contenuto) =>
  `Content-Type: ${tipo}; name="${nome}"\r\nContent-Disposition: attachment; filename="${nome}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(contenuto)}`;
const dentro = (eml) => `Content-Type: message/rfc822\r\nContent-Disposition: attachment; filename="postacert.eml"\r\n\r\n${eml}`;
const apri = (s) => apriMessaggio(new TextEncoder().encode(s), PostalMime);

describe("il messaggio allegato (postacert.eml)", () => {
  it("tira fuori la fattura col suo nome, e non i file della busta", async () => {
    const e = await apri(messaggio([
      file("IT00000000000_ab1.xml.p7m", "application/pkcs7-mime", "<x/>"),
      file("daticert.xml", "application/xml", "<d/>"),
    ]));
    expect(e.file.map((f) => f.nome)).toEqual(["IT00000000000_ab1.xml.p7m"]);
    expect(new TextDecoder().decode(e.file[0].byte)).toBe("<x/>");
    expect(e.testi).toEqual(["Buongiorno"]);
    expect(e.problemi).toEqual([]);
  });
  it("apre anche il messaggio dentro il messaggio", async () => {
    const interno = messaggio([file("fattura.pdf", "application/octet-stream", "%PDF")], "interno");
    const e = await apri(messaggio([dentro(interno)]));
    expect(e.file.map((f) => [f.nome, f.mime])).toEqual([["fattura.pdf", "application/pdf"]]);
    expect(e.problemi).toEqual([]);
  });
  it("oltre la profondità lo dice, non lo tace", async () => {
    let eml = messaggio([file("a.pdf", "application/pdf", "x")], "fondo");
    for (let i = 0; i < 4; i++) eml = messaggio([dentro(eml)], "livello".repeat(i + 1));
    const e = await apri(eml);
    expect(e.file).toEqual([]);
    expect(e.problemi.join()).toContain("troppi messaggi");
  });
  it("oltre il numero di file lo dice", async () => {
    const e = await apri(messaggio(Array.from({ length: 21 }, (_, i) => file(`f${i}.pdf`, "application/pdf", "x"))));
    expect(e.file).toHaveLength(20);
    expect(e.problemi).toHaveLength(1);
  });
  it("i tetti valgono per tutti i messaggi della stessa mail", async () => {
    const conto = { messaggi: 0, file: 0, peso: 0 };
    const eml = new TextEncoder().encode(messaggio(Array.from({ length: 15 }, (_, i) => file(`f${i}.pdf`, "application/pdf", "x"))));
    await apriMessaggio(eml, PostalMime, undefined, conto);
    expect((await apriMessaggio(eml, PostalMime, undefined, conto)).file).toHaveLength(5);
  });
  it("un testo costruito per bloccare si pulisce in fretta", async () => {
    const e = await apri(`From: a@example.org\r\nSubject: x\r\nContent-Type: text/html\r\n\r\n${"<".repeat(300000)}`);
    expect(e.testi.join("").length).toBeLessThanOrEqual(5000);
  }, 3000);
  it("un file che non è un messaggio è un problema", async () => {
    expect((await apri("non sono un messaggio")).problemi).toHaveLength(1);
  });
  it("riconosce i messaggi allegati e le ricevute del gestore", () => {
    expect(eMessaggioAllegato({ file_name: "postacert.eml" })).toBe(true);
    expect(eMessaggioAllegato({ mime: "message/rfc822", file_name: "x" })).toBe(true);
    expect(eRicevutaDelGestore("MANCATA CONSEGNA: ordine", "posta-certificata@pec.aruba.it")).toBe(true);
    expect(eRicevutaDelGestore("POSTA CERTIFICATA: Invio File 1", "posta-certificata@pec.aruba.it")).toBe(false);
    expect(eRicevutaDelGestore("CONSEGNA: ordine 5", "corriere@example.org")).toBe(false);
    const busta = "-- Messaggio di posta certificata --";
    for (const o of ["Avviso di pagamento: fattura 12", "Consegna merce: DDT 4", "Errore addebito: x", "Accettazione preventivo: x"]) {
      expect(eRicevutaDelGestore(o, "posta-certificata@pec.aruba.it", busta)).toBe(false);
    }
  });
});
