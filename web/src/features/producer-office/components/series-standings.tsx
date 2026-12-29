import { money } from "@/lib/producer-core";
import type { Loaded } from "@core/data/db";
import { ErrorState } from "@core/ui/error-state";
import { groupStandings, type Standing } from "../domain/series-points";
import { Line } from "./section";

export function SeriesStandings({ standings }: { standings: Loaded<Standing> }) {
  if (standings.failed) return <ErrorState title="Standings can't be read right now" body="Try again in a minute." />;
  if (!standings.rows.length) return <Line>No standings yet. They show once official results are posted.</Line>;
  return (
    <div className="grid gap-4">
      {groupStandings(standings.rows).map((g) => (
        <div key={g.key} className="grid gap-1">
          <h3 className="long-text">{g.className} · {g.division}</h3>
          <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
            <table className="w-full border-collapse text-left text-[15.5px]">
              <caption className="sr-only">{g.className} {g.division}</caption>
              <thead className="bg-side text-[14px]"><tr>{["Place", "Name", "Points", "Shows", "Money"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
              <tbody>
                {g.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-3 py-2 num">{r.eligible ? r.rank : <span>Not yet</span>}</td>
                    <td className="px-3 py-2">
                      <span className="font-semibold">{r.who}</span>{r.horse && <span className="block text-[14px] text-muted">{r.horse}</span>}
                      {!r.eligible && <span className="block text-[14px]">Needs more shows</span>}
                    </td>
                    <td className="px-3 py-2 num">{Number(r.points ?? 0).toLocaleString("en-US")}</td>
                    <td className="px-3 py-2 num">{r.shows}</td>
                    <td className="px-3 py-2 num">{money(r.money_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
