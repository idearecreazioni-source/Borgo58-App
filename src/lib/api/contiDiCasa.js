import { supabase } from "../supabase";
import { leggiAPagine } from "../calcoli/investimento";
import { ENTRATA_DA_CC, PRELIEVO, riferimentoDi } from "../calcoli/contiDiCasa";
import { createCashMovement, createCausale, listAllCausali, reactivateCausale, versaInBanca } from "./cash";

// Tutti i movimenti, a pagine: i saldi si fanno sull'intera storia, e una
// lettura sola si fermerebbe a mille righe senza dirlo.
export async function listMovimentiDiCasa(entityId) {
  return leggiAPagine(async (da, a) => {
    const { data, error } = await supabase
      .from("cash_movements")
      .select("*, causale:causale_id(id, label)")
      .eq("entity_id", entityId)
      .order("movement_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(da, a);
    if (error) throw error;
    return data ?? [];
  });
}

// Negozio e categoria delle ultime spese registrate da uno scontrino. La
// categoria è quella di adesso, quindi vale anche se poi è stata corretta.
export async function storiaNegozi(quante = 100) {
  const { data, error } = await supabase
    .from("spese_da_collocare")
    .select("controparte, movimento_id")
    .eq("collocata_in", "prima_nota")
    .not("controparte", "is", null)
    .not("movimento_id", "is", null)
    .order("collocata_il", { ascending: false })
    .limit(quante);
  if (error) throw error;
  if (!data?.length) return [];
  const { data: movimenti, error: err } = await supabase
    .from("cash_movements")
    .select("id, causale:causale_id(label)")
    .in("id", data.map((s) => s.movimento_id));
  if (err) throw err;
  const categorie = new Map((movimenti ?? []).map((m) => [m.id, m.causale?.label]));
  return data.map((s) => ({ negozio: s.controparte, categoria: categorie.get(s.movimento_id) }));
}

// La categoria di casa nasce la prima volta che si usa: aprire la schermata
// non scrive niente.
export async function idCategoria(label, kind) {
  const tutte = await listAllCausali();
  const trovata = tutte.find((c) => c.label === label && c.kind === kind);
  if (!trovata) return (await createCausale({ label, kind })).id;
  if (!trovata.active) await reactivateCausale(trovata.id);
  return trovata.id;
}

const riga = ({ entityId, direction, importo, data, causaleId, mezzo, nota, riferimento }) => ({
  ...(riferimento ? { riferimento_pagamento: riferimento } : {}),
  entity_id: entityId,
  direction,
  amount: importo,
  movement_date: data,
  causale_id: causaleId,
  mezzo,
  tipo_documento: "non_documentato",
  business_purpose: nota || null,
});

export async function registraDiCasa({ categoria, rata, ...campi }) {
  const causaleId = await idCategoria(categoria, campi.direction);
  return createCashMovement(riga({ ...campi, causaleId, riferimento: riferimentoDi({ rata }) }));
}

// Pagata con la carta del conto corrente: gli stessi soldi entrano in casa ed
// escono. Un solo inserimento: o entrano tutte e due le righe o nessuna.
export async function registraConCarta({ categoria, rata, ...campi }) {
  const esce = await idCategoria(categoria, "uscita");
  const entra = await idCategoria(ENTRATA_DA_CC, "entrata");
  const id = crypto.randomUUID();
  const comune = { ...campi, mezzo: "cassa" };
  const { error } = await supabase.from("cash_movements").insert([
    { id, ...riga({ ...comune, direction: "uscita", causaleId: esce, riferimento: riferimentoDi({ carta: id, rata }) }) },
    {
      id: crypto.randomUUID(),
      ...riga({ ...comune, direction: "entrata", causaleId: entra, riferimento: riferimentoDi({ carta: id }) }),
    },
  ]);
  if (error) throw error;
}

// Uno scontrino è già diventato una spesa in contanti: la si segna come pagata
// con la carta. Prima i soldi che entrano, poi il legame.
export async function segnaPagataConCarta(movimentoId, campi) {
  const entra = await idCategoria(ENTRATA_DA_CC, "entrata");
  const riferimento = riferimentoDi({ carta: movimentoId });
  const { error } = await supabase
    .from("cash_movements")
    .insert(riga({ ...campi, mezzo: "cassa", direction: "entrata", causaleId: entra, riferimento }));
  if (error) throw error;
  const { error: legame } = await supabase
    .from("cash_movements")
    .update({ riferimento_pagamento: riferimento })
    .eq("id", movimentoId);
  if (legame) {
    // Senza il legame quei soldi entrati resterebbero soli: si tolgono.
    await supabase.from("cash_movements").delete().eq("riferimento_pagamento", riferimento).eq("direction", "entrata");
    throw legame;
  }
}

/** Annullando uno scontrino pagato con la carta se ne vanno anche i soldi entrati. */
export async function togliEntrataDaCarta(movimentoId) {
  const { error } = await supabase
    .from("cash_movements")
    .delete()
    .eq("riferimento_pagamento", riferimentoDi({ carta: movimentoId }))
    .eq("direction", "entrata");
  if (error) throw error;
}

export async function creaRate(entityId, rate) {
  const { error } = await supabase.from("scadenze_previste").insert(
    rate.map((r) => ({
      entity_id: entityId,
      descrizione: r.descrizione,
      importo: r.importo,
      scade_il: r.scadeIl,
      ogni_mesi: 0,
      mezzo: "cassa",
    })),
  );
  if (error) throw error;
}

export async function cancellaRata(id) {
  const { error } = await supabase.from("scadenze_previste").delete().eq("id", id);
  if (error) throw error;
}

export async function sposta({ entityId, versoIlLibretto, importo, data, nota }) {
  if (versoIlLibretto) return versaInBanca({ entityId, importo, data, nota: nota || null });
  const esce = await idCategoria(PRELIEVO.uscita, "uscita");
  const entra = await idCategoria(PRELIEVO.entrata, "entrata");
  const comune = { entityId, importo, data, nota };
  // Un solo inserimento con due righe: o entrano tutte e due o nessuna.
  const { error } = await supabase.from("cash_movements").insert([
    riga({ ...comune, direction: "uscita", causaleId: esce, mezzo: "banca" }),
    riga({ ...comune, direction: "entrata", causaleId: entra, mezzo: "cassa" }),
  ]);
  if (error) throw error;
  return null;
}

export async function correggiDiCasa(movimento, { importo, data, categoria, mezzo, nota }, gemella = null) {
  // Le due righe della carta restano uguali, o i contanti si sposterebbero da soli.
  if (gemella) {
    const { error } = await supabase
      .from("cash_movements")
      .update({ amount: importo, movement_date: data, business_purpose: nota || null })
      .in("id", [movimento.id, gemella]);
    if (error) throw error;
  }
  const patch = {
    amount: importo,
    movement_date: data,
    mezzo,
    business_purpose: nota || null,
  };
  // Un movimento nato altrove (MEMO) tiene la sua causale se non la si cambia.
  if (categoria !== (movimento.causale?.label ?? "")) patch.causale_id = await idCategoria(categoria, movimento.direction);
  // In contanti non esiste un conto; passando al libretto lo mette il database.
  if (mezzo !== movimento.mezzo) patch.conto_id = null;
  const { error } = await supabase.from("cash_movements").update(patch).eq("id", movimento.id);
  if (error) throw error;
}

// Le due metà di uno spostamento si cancellano con un comando solo.
export async function cancellaDiCasa(ids) {
  const { error } = await supabase.from("cash_movements").delete().in("id", ids);
  if (error) throw error;
}
