// Una chiamata al modello si paga appena fatta: se la sua spesa non si scrive,
// il tetto del mese non la vede. Tre tentativi, e se falliscono lo si dice nei registri.
type Client = {
  rpc: (nome: string, argomenti: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

export async function registraSpesa(supabase: Client, nome: string, argomenti: Record<string, unknown>) {
  let ultimo: { data: unknown; error: { message: string } | null } = { data: null, error: null };
  for (let tentativo = 1; tentativo <= 3; tentativo++) {
    try {
      ultimo = await supabase.rpc(nome, argomenti);
    } catch (e) {
      ultimo = { data: null, error: { message: (e as Error).message } };
    }
    if (!ultimo.error) return ultimo;
    if (tentativo < 3) await new Promise((ok) => setTimeout(ok, 300 * tentativo));
  }
  console.error(`${nome}: spesa non registrata`, ultimo.error?.message);
  return ultimo;
}
