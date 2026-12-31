// I nomi interni del database detti come li dice il gestionale, per la scheda delle modifiche di MEMO.
// Un nome che qui manca si mostra com'è, con gli spazi: la scheda non nasconde mai un campo.

// prettier-ignore
const TAVOLE = {
  tasks: "Agenda e promemoria", suppliers: "Fornitori", supplier_invoices: "Fatture dei fornitori", ingredients: "Ingredienti",
  recipes: "Ricette", recipe_ingredients: "Ingredienti delle ricette", recipe_steps: "Passaggi delle ricette", recipe_appunti: "Appunti delle ricette",
  recipe_videos: "Video delle ricette", recipe_status_history: "Storia delle ricette", recipe_preparazioni_collegate: "Preparazioni collegate alle ricette",
  reservations: "Prenotazioni", reservation_deposits: "Caparre", customers: "Clienti", employees: "Dipendenti", employee_leaves: "Ferie e permessi",
  payslips: "Buste paga", orders: "Conti", order_items: "Voci dei conti", order_payments: "Pagamenti dei conti", order_tables: "Tavoli dei conti",
  dining_tables: "Tavoli", menus: "Menu", menu_items: "Voci del menu", daily_menus: "Menu del giorno", daily_menu_items: "Voci del menu del giorno",
  bar_items: "Voci del bar", stock_lots: "Lotti di magazzino", stock_consumptions: "Scarichi di magazzino", price_history: "Storico dei prezzi",
  shopping_list_items: "Lista della spesa", cash_movements: "Movimenti di cassa e banca", cash_causali: "Causali di cassa", entities: "Società",
  crops: "Orto", foraged_items: "Raccolta spontanea", deductible_expenses: "Spese deducibili", discounts_gifts: "Sconti e omaggi",
  service_closures: "Chiusure", service_hours: "Orari di servizio", service_settings: "Impostazioni del servizio",
  intercompany_cessions: "Cessioni fra società", tips_collected: "Mance incassate", tip_distributions: "Distribuzioni delle mance",
  tip_distribution_lines: "Quote delle mance", haccp_cleaning_logs: "Pulizie HACCP fatte", haccp_cleaning_tasks: "Pulizie HACCP da fare",
  haccp_equipment: "Attrezzature HACCP", haccp_goods_receiving: "Ricevimento merci", haccp_non_conformities: "Non conformità",
  haccp_pest_control_logs: "Controllo infestanti", haccp_temperature_logs: "Temperature", bozze_ricetta: "Bozze di ricetta",
};

// prettier-ignore
const CAMPI = {
  title: "titolo", name: "nome", first_name: "nome", last_name: "cognome", legal_name: "ragione sociale", description: "descrizione",
  notes: "note", prep_note: "nota di preparazione", haccp_notes: "note HACCP", amount: "importo", net_amount: "netto", gross_amount: "lordo",
  total_amount: "totale", full_amount: "importo intero", purchased_amount: "importo comprato", collected_amount: "incassato", quantity: "quantità",
  quantity_needed: "quantità che serve", quantity_received: "quantità ricevuta", quantity_remaining: "quantità rimasta",
  harvested_quantity: "quantità raccolta", yield_quantity: "resa", yield_unit: "unità della resa", portions_yield: "porzioni",
  due_date: "scadenza", due_time: "ora", start_date: "inizio", end_date: "fine", hire_date: "data di assunzione", sowing_date: "data di semina",
  harvest_date: "data di raccolta", expected_harvest_date: "raccolta prevista", actual_harvest_date: "raccolta fatta", expiry_date: "scadenza",
  expense_date: "data della spesa", invoice_date: "data della fattura", invoice_number: "numero della fattura",
  invoice_reference: "riferimento della fattura", cession_date: "data della cessione", collected_date: "data di incasso",
  movement_date: "data del movimento", service_date: "data del servizio", reservation_date: "data", reservation_time: "ora",
  duration_min: "durata in minuti", status: "stato", priority: "priorità", category: "categoria", subcategory: "sottocategoria",
  kind: "genere", type: "tipo", label: "etichetta", table_label: "tavolo", position: "posizione", section: "sezione", reason: "motivo",
  void_reason: "motivo dello storno", cancel_reason: "motivo dell'annullo", recurrence: "ripetizione", frequency: "frequenza",
  phone: "telefono", customer_name: "cliente", customer_phone: "telefono del cliente", customer_email: "mail del cliente",
  contact_person: "referente", contact_phone: "telefono del referente", contact_email: "mail del referente", vat_number: "partita IVA",
  tax_code: "codice fiscale", vat_rate: "aliquota IVA", vat_regime: "regime IVA", address: "indirizzo", payment_method: "metodo di pagamento",
  payment_terms: "condizioni di pagamento", delivery_days: "giorni di consegna", price: "prezzo", current_price: "prezzo attuale",
  unit_price: "prezzo unitario", unit_cost: "costo unitario", selling_price: "prezzo di vendita", coperto_price: "prezzo del coperto",
  coperto_unit_price: "prezzo del coperto", unit: "unità", active: "attivo", is_active: "attivo", party_size: "persone",
  people_count: "persone", role: "ruolo", contract_type: "tipo di contratto", leave_type: "tipo di assenza", days: "giorni",
  weekday: "giorno della settimana", phase: "fase", allergens: "allergeni", seasonality: "stagionalità", technique: "tecnica",
  equipment: "attrezzatura", waste_percentage: "scarto %", waste_percentage_default: "scarto % abituale", step_number: "passo numero",
  recipe_type: "tipo di ricetta", menu_description: "descrizione nel menu", product_description: "descrizione del prodotto",
  structure: "struttura", species: "specie", variety: "varietà", plot: "parcella", harvest_location: "luogo di raccolta",
  harvest_region: "zona di raccolta", recorded_temp_c: "temperatura rilevata", temperature_c: "temperatura", target_min_c: "temperatura minima",
  target_max_c: "temperatura massima", corrective_action: "azione correttiva", conformity: "conformità", resolved: "risolto",
  resolved_at: "risolto il", performed_at: "fatto il", performed_by: "fatto da", recorded_at: "registrato il", received_at: "ricevuto il",
  created_at: "creato il", created_by: "creato da", updated_at: "aggiornato il", completed_at: "completato il", closed_at: "chiuso il",
  opened_at: "aperto il", paid_at: "pagato il", sent_at: "inviato il", voided_at: "stornato il", prepared_at: "preparato il",
  purchased_at: "comprato il", changed_at: "cambiato il", detected_at: "rilevato il", distributed_at: "distribuito il",
  remind_at: "promemoria il", reminder_sent_at: "promemoria mandato il", notes_internal: "note interne", source: "origine",
  source_type: "tipo di origine", destination: "destinazione", direction: "verso", location: "posto", storage_type: "conservazione", conservazione_gradi: "conservazione a tre temperature",
  producer: "produttore", supplier_id: "fornitore", ingredient_id: "ingrediente", recipe_id: "ricetta", component_recipe_id: "preparazione usata",
  menu_id: "menu", daily_menu_id: "menu del giorno", event_menu_id: "menu dell'evento", bar_item_id: "voce del bar",
  order_id: "conto", order_item_id: "voce del conto", reservation_id: "prenotazione", customer_id: "scheda del cliente", employee_id: "dipendente",
  entity_id: "società", buyer_entity_id: "società che compra", seller_entity_id: "società che vende", producer_entity_id: "società che produce",
  dining_table_id: "tavolo", equipment_id: "attrezzatura", supplier_invoice_id: "fattura del fornitore",
  shopping_list_item_id: "voce della spesa", price_history_id: "prezzo storico", task_id: "promemoria", device_id: "apparecchio",
  cash_movement_id: "movimento di cassa", tag_id: "etichetta", supplier_batch_number: "lotto del fornitore", internal_lot: "lotto interno",
};

// Le parole italiane che nel database sono scritte senza accento.
const ACCENTI = { quantita: "quantità", unita: "unità", perche: "perché", societa: "società", attivita: "attività", priorita: "priorità" };

const spazi = (s) => s.replaceAll("_", " ").replace(/\b(quantita|unita|perche|societa|attivita|priorita)\b/g, (p) => ACCENTI[p]);

export const nomeTavola = (t) => (Object.hasOwn(TAVOLE, t) ? TAVOLE[t] : spazi(String(t)));

export function nomeCampo(chiave) {
  const c = String(chiave).replace(/^p_/, "");
  return Object.hasOwn(CAMPI, c) ? CAMPI[c] : spazi(c);
}
