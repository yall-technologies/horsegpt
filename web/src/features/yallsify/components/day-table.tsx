import { dayShort } from "@/lib/care-dates";
import { CAME_FROM } from "../domain/came-from";
import type { DayVisits } from "../domain/visits";

const SHORT = { link: "Link", code: "Code", search: "Search", social: "Social" } as const;

export function DayTable({ days }: { days: DayVisits[] }) {
  const most = Math.max(...days.map((d) => d.total));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right">
        <thead><tr className="border-b border-line text-[14.5px] text-muted"><th scope="col" className="py-2 text-left">Day</th>{CAME_FROM.map((c) => <th key={c.code} scope="col" className="px-1">{SHORT[c.code]}</th>)}<th scope="col" className="px-1">All</th></tr></thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day} className="border-b border-line">
              <th scope="row" className="py-2 text-left font-normal">{dayShort(d.day)}<span aria-hidden="true" className="mt-1 block h-2 rounded-full bg-teal" style={{ width: `${(d.total / most) * 100}%` }} /></th>
              {CAME_FROM.map((c) => <td key={c.code} className="px-1">{d.from[c.code] ?? 0}</td>)}
              <td className="px-1 font-semibold">{d.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
