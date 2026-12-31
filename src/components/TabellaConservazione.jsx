import { Voce } from "./Conservazione";
import { TEMPERATURE, haGradi, momentoDi } from "../lib/calcoli/conservazione";

/** In stampa: una tabella sola per tutte le parti della ricetta. */
export function TabellaConservazione({ parti }) {
  if (parti.length === 0) return null;
  const cella = "border border-b58-charcoal/30 px-2 py-1 align-top";
  return (
    <section className="hidden print:block">
      <h2 className="mb-2 font-display font-semibold text-b58-charcoal">Conservazione</h2>
      <table className="w-full testo-sala text-b58-charcoal">
        <thead>
          <tr className="text-left">
            <th scope="col" className={cella}>Parte</th>
            {TEMPERATURE.map((t) => (
              <th key={t.chiave} scope="col" className={cella}>{t.titolo}</th>
            ))}
            <th scope="col" className={cella}>Rigenerazione</th>
          </tr>
        </thead>
        <tbody>
          {parti.map(({ id, nome, ricetta }) => {
            const note = [momentoDi(ricetta), String(ricetta.conservazione ?? "").trim()].filter(Boolean).join(" ");
            return (
              <tr key={id} className="break-inside-avoid">
                <th scope="row" className={`${cella} text-left font-medium`}>
                  {nome}
                  {note && <span className="block whitespace-pre-line font-normal">{note}</span>}
                </th>
                {TEMPERATURE.map((t) => (
                  <td key={t.chiave} className={cella}>
                    {haGradi(ricetta) ? <Voce grado={ricetta.conservazione_gradi[t.chiave]} /> : "—"}
                  </td>
                ))}
                <td className={`${cella} whitespace-pre-line`}>{ricetta.rigenerazione?.trim() || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

