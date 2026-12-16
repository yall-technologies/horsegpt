import type { DrawRow } from "@/lib/data/producer";
import { whenIn } from "@/lib/producer-core";

// The order of go, as a plain table (also used by the print view).
export function DrawTable({ rows, tz, caption }: { rows: DrawRow[]; tz: string; caption: string }) {
  const times = rows.some((r) => r.ride_at);
  return (
    <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
      <table className="w-full border-collapse text-left text-[15.5px]">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-side text-[14px]">
          <tr><th scope="col" className="px-3 py-2">Draw</th><th scope="col" className="px-3 py-2">Back</th><th scope="col" className="px-3 py-2">Rider</th><th scope="col" className="px-3 py-2">Horse</th>{times && <th scope="col" className="px-3 py-2">Ride time</th>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.draw_position} className="border-t border-line">
              <td className="px-3 py-2 num font-semibold">{r.draw_position}{r.drag_before && <span className="ml-2 text-[13px] font-normal">(drag before)</span>}</td>
              <td className="px-3 py-2 num">{r.back_number ?? ""}</td>
              <td className="px-3 py-2">{r.rider_name}</td>
              <td className="px-3 py-2">{r.horse_name}</td>
              {times && <td className="px-3 py-2 num">{r.ride_at ? whenIn(r.ride_at, tz, false) : ""}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
