import { daysBetween } from "../../../../lib/care-dates.ts";
// A member's own game: streaks, saved days, level and badges, all worked out from their scored races. Admin writes the levels and badges as text.
export type ScoreRow = { card_id: string; race_date: string; points: number; win_pick: boolean; win_hit: boolean; place_hit: boolean; show_hit: boolean; exacta_hit: boolean; surprise: boolean; best: boolean; held: boolean; scored_at: string };
export type Totals = { races: number; points: number; picks: number; winners: number; exactas: number; surprises: number; held: number };
export type Streaks = { winners: number; winnersBest: number; days: number; daysBest: number; saved: number };

export function totalsOf(rows: ScoreRow[]): Totals {
  const n = (f: (r: ScoreRow) => boolean) => rows.filter(f).length;
  const live = rows.filter((r) => !r.held);
  return { races: rows.length, points: live.reduce((s, r) => s + r.points, 0), picks: n((r) => r.win_pick), winners: n((r) => r.win_hit), exactas: n((r) => r.exacta_hit), surprises: n((r) => r.surprise), held: n((r) => r.held) };
}

/** Winners in a row, counting only races with a winner pick that ran. */
export function winnerStreak(rows: ScoreRow[]): { now: number; best: number } {
  let now = 0, best = 0;
  for (const r of [...rows].filter((x) => x.win_pick).sort((a, b) => a.race_date.localeCompare(b.race_date) || a.scored_at.localeCompare(b.scored_at))) {
    now = r.win_hit ? now + 1 : 0;
    best = Math.max(best, now);
  }
  return { now, best };
}

/** Days in a row with a pick. Every `every` days in a row earns a saved day, up to `most`; a missed day uses one up. */
export function dayStreak(days: string[], today: string, every: number, most: number): { now: number; best: number; saved: number } {
  let run = 0, best = 0, saved = 0, last: string | null = null;
  for (const d of [...new Set(days)].filter((x) => x <= today).sort()) {
    const missed = last ? daysBetween(last, d) - 1 : 0;
    if (last && missed > 0 && missed <= saved) saved -= missed;
    else if (missed > 0) { run = 0; saved = 0; }
    run++;
    if (run % every === 0) saved = Math.min(most, saved + 1);
    best = Math.max(best, run);
    last = d;
  }
  const idle = last ? daysBetween(last, today) - 1 : 0;
  if (idle > saved) return { now: 0, best, saved: 0 };
  return { now: run, best, saved: saved - Math.max(0, idle) };
}

export type Level = { name: string; from: number };
export const readLevels = (text: string): Level[] => text.split(";").flatMap((x) => {
  const m = /^(.+):\s*(\d+)$/.exec(x.trim());
  return m ? [{ name: m[1]!.trim(), from: Number(m[2]) }] : [];
}).sort((a, b) => a.from - b.from);
export function levelOf(levels: Level[], points: number): { level: Level | null; next: Level | null } {
  return { level: levels.filter((l) => l.from <= points).at(-1) ?? null, next: levels.find((l) => l.from > points) ?? null };
}

export type BadgeKind = "picks" | "winners" | "exactas" | "surprises" | "streak" | "days";
export type Badge = { name: string; kind: BadgeKind; from: number };
const RULE = /^(.+):\s*(picks|winners|exactas|surprises|streak|days)\s+(\d+)$/i;
export const readBadges = (text: string): Badge[] => text.split(";").flatMap((x) => {
  const m = RULE.exec(x.trim());
  return m ? [{ name: m[1]!.trim(), kind: m[2]!.toLowerCase() as BadgeKind, from: Number(m[3]) }] : [];
});
export function badgesOf(rules: Badge[], have: Record<BadgeKind, number>): { earned: Badge[]; next: { badge: Badge; left: number }[] } {
  const waiting = rules.filter((b) => have[b.kind] < b.from).sort((a, b) => a.from - b.from);
  const next = waiting.filter((b, i) => waiting.findIndex((x) => x.kind === b.kind) === i).map((badge) => ({ badge, left: badge.from - have[badge.kind] }));
  return { earned: rules.filter((b) => have[b.kind] >= b.from), next };
}
export const WHAT_COUNTS: Record<BadgeKind, string> = { picks: "races picked", winners: "winners", exactas: "times first and second in order", surprises: "surprise winners", streak: "winners in a row", days: "days in a row" };
