// Changing a whole plan, or a plan from one day on, on a day that was moved. The form shows the moved day and time. What the member left as it was means the
// planned date, so the plan stays where it is; what the member changed counts as typed. Pure, unit-tested.
import { ymdIn } from "../../../../lib/care-dates.ts";
import type { Fields } from "./item-form.ts";
import { clockIn } from "./when.ts";

const MINUTE_MS = 60_000;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^\d{2}:\d{2}$/;
const DATE_LEN = 10;
const ONCE = ["", "none", "after_done"];

/** A day and a clock time as a number to count with. It is no real moment, so a clock change doesn't bend it. */
const wall = (ymd: string, clock: string) => Date.parse(`${ymd}T${clock || "00:00"}:00Z`);

export function onPlannedDate(f: Fields, item: { moved: boolean; status: string; at: string; occursAt: string; allDay: boolean; repeat: { freq: string } }, scope: "all" | "from" | "one", tz: string): Fields {
  const word = (name: string) => String(f.get(name) ?? "").trim();
  // One day on its own, or a plan made into a single date, goes where the form shows it. Out of the whole plan, a day that is done keeps its planned date, or it
  // would come up again.
  const once = scope === "one" || (ONCE.includes(word("repeat")) && (scope === "from" || item.status !== "done"));
  const date = word("date"), time = word("time"), endDate = word("end_date") || date, endTime = word("end_time");
  // A field that doesn't read as a date or a time goes on as typed, and the form says what is wrong with it.
  if (once || !item.moved || item.repeat.freq === "none" || !YMD.test(date) || !YMD.test(endDate) || (time && !CLOCK.test(time)) || (endTime && !CLOCK.test(endTime))) return f;
  const clock = (iso: string) => (item.allDay ? "" : clockIn(iso, tz));
  const newDate = date === ymdIn(item.at, tz) ? ymdIn(item.occursAt, tz) : date;
  const newTime = time === clock(item.at) ? clock(item.occursAt) : time;
  // It lasts as long as the form says, from its new start.
  const minutes = (wall(newDate, newTime) - wall(date, time)) / MINUTE_MS;
  const end = new Date(wall(endDate, endTime || time) + minutes * MINUTE_MS);
  if (Number.isNaN(end.getTime())) return f;
  const iso = end.toISOString();
  const now: Record<string, string> = { date: newDate, time: newTime, end_date: word("end_date") || iso.slice(0, DATE_LEN) !== newDate ? iso.slice(0, DATE_LEN) : "", end_time: endTime && iso.slice(DATE_LEN + 1, DATE_LEN + 1 + newTime.length) };
  return { get: (name) => now[name] ?? f.get(name), getAll: (name) => f.getAll(name) };
}
