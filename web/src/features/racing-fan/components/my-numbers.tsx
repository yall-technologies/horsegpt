import type { Totals } from "../domain/game";
import { winShare } from "./board-list";

/** Points, races, winners and first and second in order, with what is still waiting. */
export function MyNumbers({ totals }: { totals: Totals }) {
  const figures = [
    ["Points", String(totals.points)], ["Races", String(totals.races)],
    ["Winners", `${totals.winners} (${winShare({ winners: totals.winners, win_picks: totals.picks })}%)`], ["First and second in order", String(totals.exactas)],
  ];
  return (
    <section aria-labelledby="numbers-h" className="grid gap-2">
      <h2 id="numbers-h" className="text-[18px]">My numbers</h2>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4">
            <dt className="text-[15px] text-muted">{label}</dt>
            <dd className="text-[22px] font-bold num">{value}</dd>
          </div>
        ))}
      </dl>
      {totals.held > 0 && <p className="text-[15px] text-muted">{totals.held === 1 ? "1 race waits" : `${totals.held} races wait`} for another member to confirm the results. Those points aren&rsquo;t counted yet.</p>}
    </section>
  );
}
