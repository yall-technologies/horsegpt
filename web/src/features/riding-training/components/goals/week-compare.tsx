import { Card } from "@core/ui/card";
import { climbWords } from "../../domain/records";
import { distWords, minutesWords, type Units } from "../../domain/ride-words";
import type { Totals } from "../../domain/summary";

/** This week beside last week, the same numbers in a table. */
export function WeekCompare({ now, before, units }: { now: Totals; before: Totals; units: Units }) {
  const rows: [string, (t: Totals) => string][] = [
    ["Rides", (t) => String(t.rides)], ["Time", (t) => minutesWords(t.minutes)],
    ["Distance", (t) => distWords(t.distanceM, units)], ["Climb", (t) => climbWords(t.climbM, units)],
  ];
  return (
    <section aria-labelledby="week-h" className="mb-6 grid gap-3">
      <h2 id="week-h">This week and last week</h2>
      <Card>
        <table className="w-full text-left text-[15px]">
          <caption className="sr-only">Rides, time, distance and climb, this week and last week. Weeks start on Monday.</caption>
          <thead><tr className="border-b border-line"><th scope="col" className="py-2 pr-2"><span className="sr-only">Measure</span></th><th scope="col" className="py-2 pr-2 font-semibold">This week</th><th scope="col" className="py-2 font-semibold">Last week</th></tr></thead>
          <tbody>
            {rows.map(([label, words]) => (
              <tr key={label} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 pr-2 font-semibold">{label}</th><td className="num py-2 pr-2">{words(now)}</td><td className="num py-2">{words(before)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
}
