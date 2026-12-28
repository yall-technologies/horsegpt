import { DAYS_PER_WEEK } from "./measures.ts";
import { distWords, ymdAdd, type Units } from "./ride-words.ts";

// How much each horse has done: the last 7 days against the average week of the 4 weeks before.
// (lib/workload.ts is the lesson-horse limits, a different question.)

export const WEEKS_BEFORE = 4;
/** Within this share of the usual week reads as "about the same". */
const SAME_WITHIN = 0.2;

export type WorkLog = { animal_id: string | null; on_date: string; kind: string; minutes: number | null; distance_m: number | null };
export type Load = { minutes: number; meters: number };
export type HorseLoad = { horseId: string; recent: Load; before: Load };

/** The first day that counts. */
export const workloadFrom = (today: string) => ymdAdd(today, -(DAYS_PER_WEEK * (WEEKS_BEFORE + 1) - 1));

/** One row for each horse with work in the 5 weeks. before: a week's average. */
export function horseLoads(logs: readonly WorkLog[], today: string): HorseLoad[] {
  const from = workloadFrom(today);
  const recentFrom = ymdAdd(today, -(DAYS_PER_WEEK - 1));
  const by = new Map<string, HorseLoad>();
  for (const l of logs) {
    if (!l.animal_id || l.kind === "rest" || l.kind === "fitness" || l.on_date < from || l.on_date > today) continue;
    const row = by.get(l.animal_id) ?? { horseId: l.animal_id, recent: { minutes: 0, meters: 0 }, before: { minutes: 0, meters: 0 } };
    const recent = l.on_date >= recentFrom;
    const into = recent ? row.recent : row.before;
    const share = recent ? 1 : WEEKS_BEFORE;
    into.minutes += (l.minutes ?? 0) / share;
    into.meters += Number(l.distance_m ?? 0) / share;
    by.set(l.animal_id, row);
  }
  return [...by.values()];
}

/** A plain sentence. It compares minutes, or distance when no minutes were written down. */
export function loadWords(name: string, h: HorseLoad, units: Units = "us"): string {
  const say = (l: Load) => `${Math.round(l.minutes)} minutes and ${distWords(l.meters, units)}`;
  const first = `${name}: ${say(h.recent)} in the last 7 days.`;
  if (!h.before.minutes && !h.before.meters) return `${first} Nothing is logged for the 4 weeks before, so there is nothing to compare with yet.`;
  const [now, usual] = h.recent.minutes || h.before.minutes ? [h.recent.minutes, h.before.minutes] : [h.recent.meters, h.before.meters];
  const change = Math.abs(now - usual) <= usual * SAME_WITHIN ? "about the same as" : now > usual ? "more than" : "less than";
  return `${first} The 4 weeks before averaged ${say(h.before)} a week. The last 7 days were ${change} that.`;
}
