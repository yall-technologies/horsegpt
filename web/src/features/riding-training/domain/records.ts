// Personal records, each pointing at the ride that set it. Pure: give it the rides of one horse or all of them.
import { MPS_TO_MPH, distWords, minutesWords, mondayOf, runWords, speedWords, type Units } from "./ride-words.ts";
import { counts } from "./streaks.ts";

const M_PER_FOOT = 0.3048;

export type RideRow = {
  id: string; animal_id: string | null; kind: string; on_date: string; minutes: number | null; distance_m: number | null;
  avg_speed_mps: number | null; climb_m: number | null; run_time_ms: number | null;
};
export type RecordKey = "longest" | "fastest" | "climb" | "run" | "week";
export type RideRecord = { key: RecordKey; title: string; words: string; logId: string; on: string; monday?: string };

/** A session on a horse: not a rest day and not the rider's own workout. */
export const isRide = (l: { kind: string }) => counts({ ...l, on_date: "", minutes: null, distance_m: null, run_time_ms: null }) && l.kind !== "fitness";

export const climbWords = (m: number, u: Units) => (u === "metric" ? `${Math.round(m)} m` : `${Math.round(m / M_PER_FOOT)} ft`);

/** The first ride to reach the top value keeps the record. */
function top(rides: RideRow[], value: (r: RideRow) => number): RideRow | null {
  let best: RideRow | null = null;
  for (const r of rides) if (value(r) > 0 && (!best || value(r) > value(best))) best = r;
  return best;
}

/** @param maxMph averages faster than this are GPS mistakes and never count as a record */
export function records(logs: RideRow[], units: Units, maxMph: number): RideRecord[] {
  const rides = logs.filter(isRide).sort((a, b) => a.on_date.localeCompare(b.on_date));
  const out: RideRecord[] = [];
  const add = (key: RecordKey, title: string, r: RideRow | null, words: (r: RideRow) => string) => {
    if (r) out.push({ key, title, words: words(r), logId: r.id, on: r.on_date });
  };
  const far = top(rides, (r) => r.distance_m ?? 0);
  if (far) add("longest", "Longest ride", far, (r) => distWords(r.distance_m, units));
  else add("longest", "Longest ride", top(rides, (r) => r.minutes ?? 0), (r) => minutesWords(r.minutes));
  const speed = (r: RideRow) => ((r.avg_speed_mps ?? 0) * MPS_TO_MPH <= maxMph ? (r.avg_speed_mps ?? 0) : 0);
  add("fastest", "Fastest average", top(rides, speed), (r) => speedWords(r.avg_speed_mps, units));
  add("climb", "Most climb", top(rides, (r) => r.climb_m ?? 0), (r) => climbWords(r.climb_m ?? 0, units));
  add("run", "Best timed run", top(rides, (r) => (r.run_time_ms && r.run_time_ms > 0 ? 1 / r.run_time_ms : 0)), (r) => runWords(r.run_time_ms));
  const weeks = new Map<string, RideRow[]>();
  for (const r of rides) weeks.set(mondayOf(r.on_date), [...(weeks.get(mondayOf(r.on_date)) ?? []), r]);
  const mins = (rs: RideRow[]) => rs.reduce((s, r) => s + (r.minutes ?? 0), 0);
  let big: RideRow[] | null = null;
  for (const rs of weeks.values()) if (mins(rs) > 0 && (!big || mins(rs) > mins(big))) big = rs;
  if (big) {
    const week = big;
    add("week", "Biggest week", top(week, (r) => r.minutes ?? 0), () => `${minutesWords(mins(week))} in ${week.length} ${week.length === 1 ? "ride" : "rides"}`);
    const last = out.at(-1);
    if (last?.key === "week") last.monday = mondayOf(last.on);
  }
  return out;
}
