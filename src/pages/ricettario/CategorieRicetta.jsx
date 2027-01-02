import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ConfermaDistruttiva from "../../components/ConfermaDistruttiva";
import { senzaInglese } from "../../lib/calcoli/erroriDiRete";
import {
  aggiornaCategoriaRicetta,
  aggiornaSottocategoriaRicetta,
  creaCategoriaRicetta,
  creaSottocategoriaRicetta,
  eliminaCategoriaRicetta,
  eliminaSottocategoriaRicetta,
  listCategorieRicetta,
  listSottocategorieRicetta,
} from "../../lib/api/categorieRicetta";

const campo = "tocco-campo min-w-0 rounded-lg border border-b58-charcoal/15 bg-b58-campo px-3 testo-sala-grande";
const tasto = "tocco-campo rounded-lg border border-b58-charcoal/15 px-3 testo-sala disabled:opacity-40";

function Riga({ voce, prima, dopo, busy, onRinomina, onSposta, onNascondi, onElimina, children }) {
  const [nome, setNome] = useState(voce.nome);
  useEffect(() => setNome(voce.nome), [voce.nome]);
  return (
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
  );
}

function Nuova({ etichetta, busy, onCrea }) {
  const [nome, setNome] = useState("");
  return (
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
  );
}

export default function CategorieRicetta() {
  const [categorie, setCategorie] = useState(null);
  const [sotto, setSotto] = useState([]);
  const [errore, setErrore] = useState("");
  const [busy, setBusy] = useState(false);

  const leggi = useCallback(async () => {
    const [c, s] = await Promise.all([listCategorieRicetta(), listSottocategorieRicetta()]);
    setCategorie(c);
    setSotto(s);
  }, []);

  useEffect(() => {
    leggi().catch((e) => setErrore(senzaInglese(e, "leggere le categorie")));
  }, [leggi]);

  const fai = async (gesto) => {
    setBusy(true);
    setErrore("");
    try {
      await gesto();
      await leggi();
      return true;
    } catch (e) {
      // 23503 = la voce è usata; 23505 = il nome c'è già.
      if (e?.code === "23503") setErrore("È usata (da ricette, menu o sottocategorie): non si cancella, si può nascondere.");
      else if (e?.code === "23505") setErrore("Questo nome c'è già.");
      else setErrore(senzaInglese(e, "salvare la modifica"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Si rinumera tutto l'elenco: due voci con lo stesso numero non si
  // scambierebbero mai di posto.
  const scambia = (elenco, voce, altra, aggiorna, chiave) => async () => {
    const nuovo = elenco.map((x) => (x === voce ? altra : x === altra ? voce : x));
    for (const [i, x] of nuovo.entries()) await aggiorna(x[chiave], { ordine: (i + 1) * 10 });
  };

  const ultimoOrdine = (elenco) => Math.max(0, ...elenco.map((x) => x.ordine)) + 10;

  return (
    <div className="max-w-3xl mx-auto">
      <Link to="/ricettario/ricette" className="tocco-inline underline text-b58-terracotta-testo">
        ← Ricette
      </Link>
      <h1 className="font-display text-2xl text-b58-charcoal my-4">Categorie del Ricettario</h1>
      {errore && (
        <p role="alert" className="mb-3 testo-sala-grande text-b58-terracotta-dark-testo">
          {errore}
        </p>
      )}
      {categorie === null ? (
        !errore && <p className="testo-sala">Carico…</p>
      ) : (
        <>
          {categorie.map((c, i) => {
            const sue = sotto.filter((s) => s.categoria === c.codice);
            return (
              <section key={c.codice} className="mb-4 rounded-xl ring-1 ring-b58-charcoal/10 p-3">
                <Riga
                  voce={c}
                  prima={categorie[i - 1]}
                  dopo={categorie[i + 1]}
                  busy={busy}
                  onRinomina={(nome) => fai(() => aggiornaCategoriaRicetta(c.codice, { nome }))}
                  onSposta={(altra) => fai(scambia(categorie, c, altra, aggiornaCategoriaRicetta, "codice"))}
                  onNascondi={() => fai(() => aggiornaCategoriaRicetta(c.codice, { attiva: !c.attiva }))}
                  onElimina={c.di_sistema ? null : () => fai(() => eliminaCategoriaRicetta(c.codice))}
                />
                {c.codice !== "finger_food" && (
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
                {c.codice !== "finger_food" && (
                  <div className="ml-4 mt-2 space-y-2">
                    {sue.map((s, j) => (
                      <Riga
                        key={s.id}
                        voce={s}
                        prima={sue[j - 1]}
                        dopo={sue[j + 1]}
                        busy={busy}
                        onRinomina={(nome) => fai(() => aggiornaSottocategoriaRicetta(s.id, { nome }))}
                        onSposta={(altra) => fai(scambia(sue, s, altra, aggiornaSottocategoriaRicetta, "id"))}
                        onNascondi={() => fai(() => aggiornaSottocategoriaRicetta(s.id, { attiva: !s.attiva }))}
                        onElimina={() => fai(() => eliminaSottocategoriaRicetta(s.id))}
                      />
                    ))}
                    <Nuova
                      etichetta={`Nuova sottocategoria di ${c.nome}`}
                      busy={busy}
                      onCrea={(nome) => fai(() => creaSottocategoriaRicetta({ categoria: c.codice, nome, ordine: ultimoOrdine(sue) }))}
                    />
                  </div>
                )}
              </section>
            );
          })}
          <Nuova
            etichetta="Nuova categoria"
            busy={busy}
            onCrea={(nome) => fai(() => creaCategoriaRicetta({ nome, ordine: ultimoOrdine(categorie) }))}
          />
        </>
      )}
    </div>
  );
}
