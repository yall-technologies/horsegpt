import type { PrizeYear } from "../domain/prize-years";

const dollars = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** Published prize money, one line for each year and publisher. */
export function PrizeYears({ rows }: { rows: PrizeYear[] }) {
  if (!rows.length) return null;
  return (
    <div className="grid gap-2" data-testid="prize-years">
      <h3>Prize money by year</h3>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {rows.map((r) => (
          <li key={`${r.year}${r.from}`} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3">
            <span className="long-text"><span className="font-semibold tabular-nums">{r.year}</span> {r.from}</span>
            <span className="tabular-nums">{dollars(r.dollars)} <span className="text-muted">from {r.results} {r.results === 1 ? "result" : "results"}</span></span>
          </li>
        ))}
      </ul>
      <p className="text-[15px] text-muted">Two publishers can list the same run, so don&rsquo;t add their lines together.</p>
    </div>
  );
}
