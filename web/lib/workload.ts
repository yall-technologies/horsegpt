// Lesson horse workload: how much a horse has worked today and this week against its limits.
// Pure logic (no app imports; unit-tested in tests/unit/workload.test.mjs). Weeks run Monday to Sunday.

export type Limits = { ridesDay: number | null; minutesDay: number | null; ridesWeek: number | null; minutesWeek: number | null };
export type Use = { on: string; minutes: number | null };
export type Level = "none" | "ok" | "near" | "at" | "over";
export type Workload = {
  ridesToday: number; minutesToday: number; ridesWeek: number; minutesWeek: number;
  level: Level; reasons: string[]; ridesLeftToday: number | null;
};

const DAY = 86_400_000;
const ms = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
export function weekStart(ymd: string): string {
  const wd = (new Date(ms(ymd)).getUTCDay() + 6) % 7;
  return new Date(ms(ymd) - wd * DAY).toISOString().slice(0, 10);
}

const RANK: Record<Level, number> = { none: 0, ok: 1, near: 2, at: 3, over: 4 };
function levelFor(used: number, max: number | null): Level {
  if (max == null) return "none";
  if (used > max) return "over";
  if (used === max) return "at";
  if (used > 0 && max - used <= Math.max(1, Math.floor(max * 0.2))) return "near";
  return "ok";
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Today's and this week's totals for one horse, and how close it is to each limit. */
export function workload(uses: Use[], limits: Limits | null, today: string): Workload {
  const ws = weekStart(today);
  const todays = uses.filter((u) => u.on === today);
  const week = uses.filter((u) => u.on >= ws && u.on <= today);
  const sum = (xs: Use[]) => xs.reduce((s, u) => s + (u.minutes ?? 0), 0);
  const w: Workload = { ridesToday: todays.length, minutesToday: sum(todays), ridesWeek: week.length, minutesWeek: sum(week), level: "none", reasons: [], ridesLeftToday: null };
  if (!limits) return w;
  const checks: [number, number | null, string][] = [
    [w.ridesToday, limits.ridesDay, "rides today"],
    [w.minutesToday, limits.minutesDay, "minutes today"],
    [w.ridesWeek, limits.ridesWeek, "rides this week"],
    [w.minutesWeek, limits.minutesWeek, "minutes this week"],
  ];
  let level: Level = "none";
  for (const [used, max, what] of checks) {
    const l = levelFor(used, max);
    if (RANK[l] > RANK[level]) level = l;
    if (l === "over") w.reasons.push(`Over the limit: ${used} of ${max} ${what}`);
    else if (l === "at") w.reasons.push(`At the limit: ${used} of ${max} ${what}`);
    else if (l === "near") w.reasons.push(`Close to the limit: ${used} of ${max} ${what}`);
  }
  w.level = level;
  const left = [limits.ridesDay != null ? limits.ridesDay - w.ridesToday : null, limits.ridesWeek != null ? limits.ridesWeek - w.ridesWeek : null]
    .filter((x): x is number => x != null);
  w.ridesLeftToday = left.length ? Math.max(0, Math.min(...left)) : null;
  return w;
}

/** Would one more ride of `minutes` put the horse at or over a limit? Used to warn before saving. */
export function wouldExceed(uses: Use[], limits: Limits | null, today: string, minutes: number | null): string | null {
  if (!limits) return null;
  const after = workload([...uses, { on: today, minutes }], limits, today);
  if (after.level === "over") return after.reasons.find((r) => r.startsWith("Over")) ?? "Over the limit";
  return null;
}

export const LEVEL_WORDS: Record<Level, string> = { none: "No limit set", ok: "OK to ride", near: "Close to limit", at: "At limit", over: "Over limit" };

export function limitsSummary(l: Limits): string {
  const parts: string[] = [];
  if (l.ridesDay != null) parts.push(`${plural(l.ridesDay, "ride")} a day`);
  if (l.minutesDay != null) parts.push(`${l.minutesDay} min a day`);
  if (l.ridesWeek != null) parts.push(`${plural(l.ridesWeek, "ride")} a week`);
  if (l.minutesWeek != null) parts.push(`${l.minutesWeek} min a week`);
  return parts.join(" · ") || "No limits set";
}
