import type { Season } from "../domain/story";

const DOLLAR = 100;
const money = (cents: number) => (cents ? (cents / DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" }) : "None listed");

/** Each year's totals from the results saved on this horse. */
export function SeasonTable({ seasons }: { seasons: Season[] }) {
  if (!seasons.length) return null;
  return (
    <section aria-labelledby="seasons" className="grid gap-3" data-testid="seasons">
      <h2 id="seasons">Season by season</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {seasons.map((s) => (
          <li key={s.year} className="grid gap-1 rounded-[16px] border border-line bg-card px-4 py-3">
            <h3>{s.year}</h3>
            <p>{s.runs} {s.runs === 1 ? "run" : "runs"}, {s.wins} {s.wins === 1 ? "win" : "wins"}, {s.placed} in the top 3</p>
            <p className="text-muted">Prize money: <span className="tabular-nums">{money(s.cents)}</span></p>
          </li>
        ))}
      </ul>
      <p className="text-[15px] text-muted">Counted from the results saved on this horse. Published results are on the Results tab.</p>
    </section>
  );
}
