import type { ResultRow } from "@/lib/data/producer";
import { fmtTime, money } from "@/lib/producer-core";
import { TieRoll } from "@features/producer-office/server";

// Placings and payouts by division.
export function ResultsTable({ eventId, classId, rows, caption }: { eventId: string; classId: string; rows: ResultRow[]; caption: string }) {
  const divs = [...new Set(rows.map((r) => r.division ?? "No time"))].sort((a, b) => (a === "No time" ? 1 : b === "No time" ? -1 : a.localeCompare(b)));
  return (
    <div className="grid gap-3">
      {divs.map((d) => {
        const list = rows.filter((r) => (r.division ?? "No time") === d).sort((a, b) => (a.place ?? 999) - (b.place ?? 999) || (a.run_order ?? 0) - (b.run_order ?? 0));
        return (
          <div key={d} tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
            <table className="w-full border-collapse text-left text-[15.5px]">
              <caption className="bg-side px-3 py-2 text-left font-semibold">{caption}: {d}</caption>
              <thead className="text-[14px]"><tr><th scope="col" className="px-3 py-2">Place</th><th scope="col" className="px-3 py-2">Rider</th><th scope="col" className="px-3 py-2">Horse</th><th scope="col" className="px-3 py-2">Time</th><th scope="col" className="px-3 py-2">Money</th></tr></thead>
              <tbody>
                {list.map((r, i) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="px-3 py-2 num font-semibold">
                      <span className="whitespace-nowrap">{r.place ? (r.tie_count > 1 ? `T-${r.place}` : r.place) : "–"}</span>
                      {r.place != null && r.tie_count > 1 && <span className="ml-2 text-[13px] font-normal">Tied</span>}
                      {r.prize_rank === 1 && <span className="block text-[13px]">Takes the prize</span>}
                      {r.place != null && r.tie_count > 1 && list[i - 1]?.place !== r.place && !list.some((x) => x.place === r.place && x.prize_rank != null) && <TieRoll eventId={eventId} classId={classId} division={d} place={r.place} />}
                    </td>
                    <td className="px-3 py-2">{r.rider_name}</td>
                    <td className="px-3 py-2">{r.horse_name}</td>
                    <td className="px-3 py-2 num">{r.no_time_code ?? (r.time_seconds != null ? fmtTime(r.time_seconds) : r.score ?? "")}</td>
                    <td className="px-3 py-2 num">{r.money_cents ? money(r.money_cents) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
