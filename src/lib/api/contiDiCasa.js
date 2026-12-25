import { supabase } from "../supabase";
import { leggiAPagine } from "../calcoli/investimento";
import { PRELIEVO } from "../calcoli/contiDiCasa";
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

// La categoria di casa nasce la prima volta che si usa: aprire la schermata
// non scrive niente.
export async function idCategoria(label, kind) {
  const tutte = await listAllCausali();
  const trovata = tutte.find((c) => c.label === label && c.kind === kind);
  if (!trovata) return (await createCausale({ label, kind })).id;
  if (!trovata.active) await reactivateCausale(trovata.id);
  return trovata.id;
}

const riga = ({ entityId, direction, importo, data, causaleId, mezzo, nota }) => ({
  entity_id: entityId,
  direction,
  amount: importo,
  movement_date: data,
  causale_id: causaleId,
  mezzo,
  tipo_documento: "non_documentato",
  business_purpose: nota || null,
});

export async function registraDiCasa({ categoria, ...campi }) {
  const causaleId = await idCategoria(categoria, campi.direction);
  return createCashMovement(riga({ ...campi, causaleId }));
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

export async function correggiDiCasa(movimento, { importo, data, categoria, mezzo, nota }) {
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
