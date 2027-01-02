import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import { senzaInglese } from "../../lib/calcoli/erroriDiRete";
import {
  aggiornaCategoriaRicetta,
  aggiornaSottocategoriaRicetta,
  creaCategoriaRicetta,
  creaSottocategoriaRicetta,
  aggiornaGruppoTag,
  aggiornaTagRicetta,
  creaGruppoTag,
  creaTagRicetta,
  eliminaGruppoTag,
  eliminaTagRicetta,
  listGruppiTag,
  listTagRicetta,
  unisciCategorie,
  unisciSottocategorie,
  unisciTag,
  eliminaCategoriaRicetta,
  eliminaSottocategoriaRicetta,
  listCategorieRicetta,
  listSottocategorieRicetta,
} from "../../lib/api/categorieRicetta";
import { alberoDi, rientrata } from "../../lib/calcoli/categorieRicetta";
import { normalizzaTag } from "../../lib/calcoli/archivioRicette";

const campo = "tocco-campo min-w-0 rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 testo-sala-grande";
const tasto = "tocco-campo rounded-lg border border-b58-charcoal/15 px-3 testo-sala disabled:opacity-40";

// L'avviso di errore esce vicino a ciò che si è toccato: ogni zona si segna
// quando la si usa, e mostra l'errore se è toccato a lei.
const Avvisi = createContext({ errore: null, tocco: () => {} });

function Zona({ className, style, children }) {
  const id = useId();
  const { errore, tocco } = useContext(Avvisi);
  const segna = () => tocco(id);
  return (
    <div className={className} style={style} onClickCapture={segna} onChangeCapture={segna} onSubmitCapture={segna}>
      {children}
      {errore?.dove === id && (
        <p role="alert" className="mt-1 testo-sala-grande text-b58-terracotta-dark-testo">
          {errore.testo}
        </p>
      )}
    </div>
  );
}

function Riga({ voce, prima, dopo, busy, onRinomina, onSposta, onNascondi, onElimina, children }) {
  const [nome, setNome] = useState(voce.nome);
  useEffect(() => setNome(voce.nome), [voce.nome]);
  return (
    <Zona>
    <div className="flex flex-wrap items-center gap-2">
      <input
        aria-label={`Nome di ${voce.nome}`}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        className={`${campo} flex-1 basis-40 ${voce.attiva ? "" : "opacity-60"}`}
      />
      {nome.trim() && nome.trim() !== voce.nome && (
        <button type="button" disabled={busy} className={tasto} onClick={() => onRinomina(nome.trim())}>
          Salva il nome
        </button>
      )}
      <button type="button" disabled={busy || !prima} className={tasto} aria-label={`Sposta su ${voce.nome}`} onClick={() => onSposta(prima)}>
        ↑
      </button>
      <button type="button" disabled={busy || !dopo} className={tasto} aria-label={`Sposta giù ${voce.nome}`} onClick={() => onSposta(dopo)}>
        ↓
      </button>
      <button type="button" disabled={busy} className={tasto} onClick={onNascondi}>
        {voce.attiva ? "Nascondi" : "Mostra"}
      </button>
      {onElimina && (
        <ConfermaDistruttiva
          etichetta="Cancella"
          domanda={`Cancellare «${voce.nome}»?`}
          etichettaConferma="Sì, cancella"
          disabilitato={busy}
          onConferma={onElimina}
        />
      )}
      {children}
    </div>
    </Zona>
  );
}

// Unire è senza ritorno: si sceglie la voce, poi si conferma.
function Unisci({ voce, fra, busy, onUnisci }) {
  const [verso, setVerso] = useState("");
  const scelta = fra.find((x) => x.valore === verso);
  if (!fra.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <select aria-label={`Unisci ${voce} con`} value={verso} onChange={(e) => setVerso(e.target.value)} className={campo}>
        <option value="">Unisci con…</option>
        {fra.map((x) => (
          <option key={x.valore} value={x.valore}>{x.nome}</option>
        ))}
      </select>
      {scelta && (
        <ConfermaDistruttiva
          etichetta="Unisci"
          domanda={`«${voce}» sparisce e le sue ricette passano a «${scelta.nome}». Procedo?`}
          etichettaConferma="Sì, unisci"
          disabilitato={busy}
          onConferma={() => onUnisci(verso)}
        />
      )}
    </span>
  );
}

const ELENCHI = [
  { per: "piatti", titolo: "Categorie dei piatti" },
  { per: "preparazioni", titolo: "Categorie delle preparazioni" },
];

function Nuova({ etichetta, busy, onCrea }) {
  const [nome, setNome] = useState("");
  return (
    <Zona>
    <form
      className="flex flex-wrap gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (nome.trim() && (await onCrea(nome.trim()))) setNome("");
      }}
    >
      <input aria-label={etichetta} placeholder={etichetta} value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} className={`${campo} flex-1`} />
      <button type="submit" disabled={busy || !nome.trim()} className={tasto}>
        Aggiungi
      </button>
    </form>
    </Zona>
  );
}

export default function CategorieRicetta() {
  const [categorie, setCategorie] = useState(null);
  const [sotto, setSotto] = useState([]);
  const [gruppi, setGruppi] = useState([]);
  const [tag, setTag] = useState([]);
  const [errore, setErrore] = useState(null);
  const ultimo = useRef(null);
  const [figliaDi, setFigliaDi] = useState(null);
  const [busy, setBusy] = useState(false);

  const leggi = useCallback(async () => {
    const [c, s, g, t] = await Promise.all([
      listCategorieRicetta(),
      listSottocategorieRicetta(),
      listGruppiTag(),
      listTagRicetta(),
    ]);
    setCategorie(c);
    setSotto(s);
    setGruppi(g);
    setTag(t);
  }, []);

  useEffect(() => {
    leggi().catch((e) => setErrore({ testo: senzaInglese(e, "leggere le categorie"), dove: null }));
  }, [leggi]);

  const fai = async (gesto) => {
    setBusy(true);
    setErrore(null);
    // La voce toccata si fissa adesso: mentre si salva se ne può toccare un'altra.
    const dove = ultimo.current;
    const segnala = (testo) => setErrore({ testo, dove });
    try {
      await gesto();
      await leggi();
      return true;
    } catch (e) {
      // 23503 = la voce è usata; 23505 = il nome c'è già; P0001 = la frase la scrive il database.
      if (e?.code === "23503") segnala("È usata: non si cancella, si può nascondere o unire.");
      else if (e?.code === "23505") segnala("Questo nome c'è già: rinomina o unisci prima le due voci.");
      else if (e?.code === "P0001") segnala(e.message);
      else segnala(senzaInglese(e, "salvare la modifica"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Si rinumera tutto l'elenco: due voci con lo stesso numero non si
  // scambierebbero mai di posto.
  const scambia = (elenco, voce, altra, aggiorna, chiave) => async () => {
    const nuovo = elenco.map((x) => (x[chiave] === voce[chiave] ? altra : x[chiave] === altra[chiave] ? voce : x));
    for (const [i, x] of nuovo.entries()) await aggiorna(x[chiave], { ordine: (i + 1) * 10 });
  };

  const ultimoOrdine = (elenco) => Math.max(0, ...elenco.map((x) => x.ordine)) + 10;

  return (
    <Avvisi.Provider value={{ errore, tocco: (id) => (ultimo.current = id) }}>
    <div className="max-w-3xl mx-auto">
      <Link to="/ricettario/ricette" className="tocco-inline underline text-b58-terracotta-testo">
        ← Ricette
      </Link>
      <h1 className="font-display text-2xl text-b58-charcoal my-4">Categorie e tag del Ricettario</h1>
      {errore && errore.dove === null && (
        <p role="alert" className="mb-3 testo-sala-grande text-b58-terracotta-dark-testo">
          {errore.testo}
        </p>
      )}
      {categorie === null ? (
        !errore && <p className="testo-sala">Carico…</p>
      ) : (
        <>
          {ELENCHI.map(({ per, titolo }) => {
            const elenco = categorie.filter((c) => c.per === per);
            return (
              <div key={per} className="mb-6">
                <h2 className="font-display text-xl text-b58-charcoal mb-2">{titolo}</h2>
                {elenco.map((c, i) => {
                  const albero = alberoDi(sotto, c.codice);
                  return (
                    <section key={c.codice} className="mb-4 rounded-xl ring-1 ring-b58-charcoal/10 p-3 space-y-2">
                      <Riga
                        voce={c}
                        prima={elenco[i - 1]}
                        dopo={elenco[i + 1]}
                        busy={busy}
                        onRinomina={(nome) => fai(() => aggiornaCategoriaRicetta(c.codice, { nome }))}
                        onSposta={(altra) => fai(scambia(categorie, c, altra, aggiornaCategoriaRicetta, "codice"))}
                        onNascondi={() => fai(() => aggiornaCategoriaRicetta(c.codice, { attiva: !c.attiva }))}
                        onElimina={c.di_sistema ? null : () => fai(() => eliminaCategoriaRicetta(c.codice))}
                      >
                        {!c.di_sistema && (
                          <Unisci
                            voce={c.nome}
                            busy={busy}
                            fra={elenco.filter((x) => x !== c && x.codice !== "finger_food").map((x) => ({ valore: x.codice, nome: x.nome }))}
                            onUnisci={(verso) => fai(() => unisciCategorie(c.codice, verso))}
                          />
                        )}
                      </Riga>
                      {c.codice !== "finger_food" && (
                        <Zona>
                        <div className="flex flex-wrap items-center gap-4">
                          {(!c.di_sistema || c.codice === "pani_derivati") && (
                            <label className="flex items-center gap-2 testo-sala">
                              Elenco
                              <select
                                className={campo}
                                value={c.per}
                                disabled={busy}
                                onChange={(e) =>
                                  fai(() =>
                                    aggiornaCategoriaRicetta(c.codice, {
                                      per: e.target.value,
                                      ...(e.target.value === "preparazioni" ? { in_menu: false } : {}),
                                    }),
                                  )
                                }
                              >
                                <option value="piatti">dei piatti</option>
                                <option value="preparazioni">delle preparazioni</option>
                              </select>
                            </label>
                          )}
                          {c.per === "piatti" && (
                            <label className="tocco-riga flex items-center gap-2 testo-sala-grande">
                              <input
                                type="checkbox"
                                checked={c.in_menu}
                                disabled={busy}
                                onChange={() => fai(() => aggiornaCategoriaRicetta(c.codice, { in_menu: !c.in_menu }))}
                              />
                              Compare nel menu e in sala
                            </label>
                          )}
                        </div>
                        </Zona>
                      )}
                      {c.codice !== "finger_food" && (
                        <div className="space-y-2">
                          {albero.map((s) => {
                            const sorelle = albero.filter((x) => x.livello === s.livello && x.madre === s.madre);
                            const j = sorelle.indexOf(s);
                            // Sotto se stessa o sotto una sua sotto-voce non ci va.
                            const sue = new Set([s.id]);
                            for (const x of albero) if (sue.has(x.madre)) sue.add(x.id);
                            return (
                              <div key={s.id} style={{ marginLeft: `${(s.livello + 1) * 1}rem` }}>
                                <Riga
                                  voce={s}
                                  prima={sorelle[j - 1]}
                                  dopo={sorelle[j + 1]}
                                  busy={busy}
                                  onRinomina={(nome) => fai(() => aggiornaSottocategoriaRicetta(s.id, { nome }))}
                                  onSposta={(altra) => fai(scambia(sorelle, s, altra, aggiornaSottocategoriaRicetta, "id"))}
                                  onNascondi={() => fai(() => aggiornaSottocategoriaRicetta(s.id, { attiva: !s.attiva }))}
                                  onElimina={() => fai(() => eliminaSottocategoriaRicetta(s.id))}
                                >
                                  <button
                                    type="button"
                                    disabled={busy}
                                    className={tasto}
                                    aria-expanded={figliaDi === s.id}
                                    onClick={() => setFigliaDi(figliaDi === s.id ? null : s.id)}
                                  >
                                    + Sotto {s.nome}
                                  </button>
                                  <select
                                    aria-label={`Sposta ${s.nome} sotto`}
                                    className={campo}
                                    disabled={busy}
                                    value=""
                                    onChange={(e) => {
                                      const [categoria, madre] = e.target.value.split("|");
                                      if (categoria) fai(() => aggiornaSottocategoriaRicetta(s.id, { categoria, madre: madre || null }));
                                    }}
                                  >
                                    <option value="">Sposta sotto…</option>
                                    {elenco
                                      .filter((x) => x.codice !== "finger_food")
                                      .map((x) => (
                                        <optgroup key={x.codice} label={x.nome}>
                                          <option value={`${x.codice}|`}>direttamente in {x.nome}</option>
                                          {alberoDi(sotto, x.codice)
                                            .filter((y) => !sue.has(y.id))
                                            .map((y) => (
                                              <option key={y.id} value={`${x.codice}|${y.id}`}>{rientrata(y)}</option>
                                            ))}
                                        </optgroup>
                                      ))}
                                  </select>
                                  <Unisci
                                    voce={s.nome}
                                    busy={busy}
                                    fra={albero.filter((x) => x.id !== s.id).map((x) => ({ valore: x.id, nome: x.nome }))}
                                    onUnisci={(verso) => fai(() => unisciSottocategorie(s.id, verso))}
                                  />
                                </Riga>
                                {figliaDi === s.id && (
                                  <div className="ml-4 mt-2">
                                    <Nuova
                                      etichetta={`Nuova sottocategoria sotto ${s.nome}`}
                                      busy={busy}
                                      onCrea={(nome) =>
                                        fai(() =>
                                          creaSottocategoriaRicetta({ categoria: c.codice, nome, madre: s.id, ordine: ultimoOrdine(albero) }),
                                        )
                                      }
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          <Nuova
                            etichetta={`Nuova sottocategoria di ${c.nome}`}
                            busy={busy}
                            onCrea={(nome) =>
                              fai(() => creaSottocategoriaRicetta({ categoria: c.codice, nome, ordine: ultimoOrdine(albero) }))
                            }
                          />
                        </div>
                      )}
                    </section>
                  );
                })}
                <Nuova
                  etichetta={per === "piatti" ? "Nuova categoria di piatti" : "Nuova categoria di preparazioni"}
                  busy={busy}
                  onCrea={(nome) => fai(() => creaCategoriaRicetta({ nome, ordine: ultimoOrdine(categorie), per }))}
                />
              </div>
            );
          })}
          <h2 className="font-display text-xl text-b58-charcoal mb-2">Tag</h2>
          {[...gruppi, { id: null, nome: "Senza gruppo" }].map((g, i) => {
            const voci = tag.filter((t) => t.gruppo_id === g.id);
            if (g.id === null && !voci.length) return null;
            return (
              <section key={g.id ?? "senza"} className="mb-4 rounded-xl ring-1 ring-b58-charcoal/10 p-3 space-y-2">
                {g.id ? (
                  <Riga
                    voce={{ ...g, attiva: g.attivo }}
                    prima={gruppi[i - 1]}
                    dopo={gruppi[i + 1]}
                    busy={busy}
                    onRinomina={(nome) => fai(() => aggiornaGruppoTag(g.id, { nome }))}
                    onSposta={(altra) =>
                      fai(scambia(gruppi, g, altra, aggiornaGruppoTag, "id"))
                    }
                    onNascondi={() => fai(() => aggiornaGruppoTag(g.id, { attivo: !g.attivo }))}
                    onElimina={() => fai(() => eliminaGruppoTag(g.id))}
                  />
                ) : (
                  <p className="testo-sala-grande">{g.nome}</p>
                )}
                <div className="ml-4 space-y-2">
                  {voci.map((t, j) => (
                    <Riga
                      key={t.id}
                      voce={{ ...t, attiva: t.attivo }}
                      prima={voci[j - 1]}
                      dopo={voci[j + 1]}
                      busy={busy}
                      onRinomina={(nome) => fai(() => aggiornaTagRicetta(t.id, { nome: normalizzaTag(nome) }))}
                      onSposta={(altra) => fai(scambia(voci, voci[j], altra, aggiornaTagRicetta, "id"))}
                      onNascondi={() => fai(() => aggiornaTagRicetta(t.id, { attivo: !t.attivo }))}
                      onElimina={() => fai(() => eliminaTagRicetta(t.id))}
                    >
                      <select
                        aria-label={`Gruppo di ${t.nome}`}
                        className={campo}
                        disabled={busy}
                        value={t.gruppo_id ?? ""}
                        onChange={(e) => fai(() => aggiornaTagRicetta(t.id, { gruppo_id: e.target.value || null }))}
                      >
                        <option value="">Senza gruppo</option>
                        {gruppi.map((x) => (
                          <option key={x.id} value={x.id}>{x.nome}</option>
                        ))}
                      </select>
                      <Unisci
                        voce={t.nome}
                        busy={busy}
                        fra={tag.filter((x) => x.id !== t.id).map((x) => ({ valore: x.id, nome: x.nome }))}
                        onUnisci={(verso) => fai(() => unisciTag(t.id, verso))}
                      />
                    </Riga>
                  ))}
                  {g.id && (
                    <Nuova
                      etichetta={`Nuovo tag in ${g.nome}`}
                      busy={busy}
                      onCrea={(nome) =>
                        fai(() => creaTagRicetta({ nome: normalizzaTag(nome), gruppo_id: g.id, ordine: ultimoOrdine(voci) }))
                      }
                    />
                  )}
                </div>
              </section>
            );
          })}
          <Nuova etichetta="Nuovo gruppo di tag" busy={busy} onCrea={(nome) => fai(() => creaGruppoTag({ nome, ordine: ultimoOrdine(gruppi) }))} />
        </>
      )}
    </div>
    </Avvisi.Provider>
  );
}
