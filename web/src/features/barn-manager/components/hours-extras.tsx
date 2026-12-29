import { addDays, timeIn, ymdIn } from "@/lib/care-dates";
import { hm, weekHours } from "@/lib/barn-hours";
import { timeEntries } from "@/lib/data/barn-deep";
import { peopleNames } from "../data/people";
import { hourLines } from "../data/rules";
import { barnRows } from "../data/rows";
import { dayWords, dots } from "../domain/say";
import { Part, Row, Rows } from "./panel";
import { Warnings } from "./warnings";

type Entry = { id: string; user_id: string; clock_in: string; clock_out: string | null; job: string | null; away_why: string | null; on_tablet: boolean };
const LAST_DAY = 6;
const HOUR = 3_600_000;

/** Who is over the hours line, who needs a break, and who clocked in away from the barn. A worker sees their own. */
export async function HoursExtras({ barn, week, me, tz, today }: { barn: string; week: string; me: string | null; tz: string; today: string }) {
  const end = addDays(week, LAST_DAY);
  const [names, lines, entries, list] = await Promise.all([peopleNames(barn, me), hourLines(barn), timeEntries(barn, week, end), barnRows<Entry>("time_entries", "id,user_id,clock_in,clock_out,job,away_why,on_tablet", barn, { from: { clock_in: `${week}T00:00:00Z` }, order: "clock_in" })]);
  const people = weekHours(entries.rows, names, week, (iso) => ymdIn(iso, tz));
  const now = new Date().getTime();
  const notes = [
    ...people.filter((p) => p.total > lines.overtime).map((p) => `${p.name}: ${hm(p.total)} this week, over ${lines.overtime} hours.`),
    ...list.rows.filter((e) => !e.clock_out && (now - Date.parse(e.clock_in)) / HOUR >= lines.rest).map((e) => `${names.get(e.user_id) ?? "A teammate"}: clocked in for ${hm((now - Date.parse(e.clock_in)) / HOUR)}. Time for a break?`),
  ];
  const said = list.rows.filter((e) => ymdIn(e.clock_in, tz) <= end && (e.away_why || e.job));
  return (
    <div className="grid gap-6">
      <Warnings title="Hours to look at" list={notes} />
      {said.length > 0 && <Part title="Notes on the clock"><Rows label="Notes on the clock">{said.map((e) => <Row key={e.id} title={`${names.get(e.user_id) ?? "A teammate"}, ${dayWords(ymdIn(e.clock_in, tz), today)} at ${timeIn(e.clock_in, tz)}`} more={dots(e.job, e.away_why && `Away from the barn: ${e.away_why}`, e.on_tablet && "on the tablet")} />)}</Rows></Part>}
    </div>
  );
}
