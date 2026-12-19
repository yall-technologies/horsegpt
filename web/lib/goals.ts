import { need } from "../src/core/data/need.ts";
// Goals, streaks and badges: pure logic (no app imports; unit-tested in tests/unit/goals.test.mjs).
// A goal has a target per period ("ride 5 days a week") or in total ("haul to 10 rodeos").
// Logs are { on: "YYYY-MM-DD", amount }. Dates are plain calendar days in the member's time zone.

export type GoalPeriod = "day" | "week" | "month" | "year" | "total";
export type GoalCounts = "days" | "times";
export type GoalLike = { target: number; period: GoalPeriod; counts: GoalCounts; startsOn: string; endsOn?: string | null };
export type GoalLog = { on: string; amount: number };
export type Badge = { id: "first" | "met" | "half" | "streak3" | "streak10" | "fifty" | "hundred"; label: string; detail: string; earnedOn: string };
export type GoalProgress = {
  current: number; target: number; met: boolean; pct: number; streak: number; bestStreak: number; total: number;
  periodLabel: string; badges: Badge[]; left: number; daysLeftInPeriod: number | null;
};

const DAY = 86_400_000;
const toMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDaysYmd = (ymd: string, n: number) => fromMs(toMs(ymd) + n * DAY);

/** First day of the period that holds `ymd` (weeks start on Monday). */
export function periodStart(ymd: string, period: GoalPeriod): string {
  switch (period) {
    case "day": return ymd;
    case "week": { const wd = (new Date(toMs(ymd)).getUTCDay() + 6) % 7; return addDaysYmd(ymd, -wd); }
    case "month": return `${ymd.slice(0, 7)}-01`;
    case "year": return `${ymd.slice(0, 4)}-01-01`;
    case "total": return "0000-01-01";
  }
}
/** First day of the next period. */
export function nextPeriodStart(start: string, period: GoalPeriod): string {
  switch (period) {
    case "day": return addDaysYmd(start, 1);
    case "week": return addDaysYmd(start, 7);
    case "month": { const y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7)); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`; }
    case "year": return `${Number(start.slice(0, 4)) + 1}-01-01`;
    case "total": return "9999-12-31";
  }
}
export function prevPeriodStart(start: string, period: GoalPeriod): string {
  if (period === "week") return addDaysYmd(start, -7);
  return periodStart(addDaysYmd(start, -1), period);
}

export const PERIOD_WORD: Record<GoalPeriod, string> = { day: "day", week: "week", month: "month", year: "year", total: "in total" };

/** "5 days a week", "10 times in total". */
export function goalRule(g: Pick<GoalLike, "target" | "period" | "counts">): string {
  const unit = g.counts === "days" ? (g.target === 1 ? "day" : "days") : g.target === 1 ? "time" : "times";
  return g.period === "total" ? `${g.target} ${unit} in total` : `${g.target} ${unit} a ${PERIOD_WORD[g.period]}`;
}

type Period = { start: string; value: number; metOn: string | null };

/** Value of each period with logs, oldest first, and the day each one reached the target. */
function periods(g: GoalLike, logs: GoalLog[]): Map<string, Period> {
  const sorted = logs.filter((l) => l.on >= g.startsOn && (!g.endsOn || l.on <= g.endsOn)).sort((a, b) => a.on.localeCompare(b.on));
  const out = new Map<string, Period>();
  const seenDays = new Map<string, Set<string>>();
  for (const l of sorted) {
    const start = periodStart(l.on, g.period);
    const p = out.get(start) ?? { start, value: 0, metOn: null };
    if (g.counts === "days") {
      const s = seenDays.get(start) ?? new Set<string>();
      if (!s.has(l.on)) { s.add(l.on); p.value += 1; }
      seenDays.set(start, s);
    } else p.value += Math.max(0, l.amount);
    if (!p.metOn && p.value >= g.target) p.metOn = l.on;
    out.set(start, p);
  }
  return out;
}

const BADGE_TEXT: Record<Badge["id"], [string, string]> = {
  first: ["First log", "You logged the first one."],
  half: ["Halfway", "Half of the way to your total."],
  met: ["Goal met", "You hit the target."],
  streak3: ["3 in a row", "Target met 3 periods in a row."],
  streak10: ["10 in a row", "Target met 10 periods in a row."],
  fifty: ["50 logged", "50 logged on this goal."],
  hundred: ["100 logged", "100 logged on this goal."],
};
const badge = (id: Badge["id"], earnedOn: string): Badge => ({ id, label: BADGE_TEXT[id][0], detail: BADGE_TEXT[id][1], earnedOn });

/** Progress this period, the streak of periods in a row that met the target, and every badge earned. */
export function goalProgress(g: GoalLike, logs: GoalLog[], today: string): GoalProgress {
  const ps = periods(g, logs);
  const curStart = periodStart(today, g.period);
  const current = ps.get(curStart)?.value ?? 0;
  const met = current >= g.target;
  const sorted = [...ps.values()].sort((a, b) => a.start.localeCompare(b.start));
  const inRange = logs.filter((l) => l.on >= g.startsOn && (!g.endsOn || l.on <= g.endsOn)).sort((a, b) => a.on.localeCompare(b.on));
  const total = g.counts === "days" ? new Set(inRange.map((l) => l.on)).size : inRange.reduce((s, l) => s + Math.max(0, l.amount), 0);

  // Streaks (not for "in total" goals).
  let streak = 0, bestStreak = 0;
  const badges: Badge[] = [];
  if (inRange.length) badges.push(badge("first", need(inRange[0], "inRange[0]").on));
  if (g.period !== "total") {
    let p = met ? curStart : prevPeriodStart(curStart, g.period);
    const floor = periodStart(g.startsOn, g.period);
    while (p >= floor && (ps.get(p)?.metOn ?? null)) { streak++; p = prevPeriodStart(p, g.period); }
    // Best run and the day each streak badge was earned, walking periods oldest first.
    let run = 0, prev: string | null = null;
    for (const per of sorted) {
      if (!per.metOn) { run = 0; prev = per.start; continue; }
      run = prev && nextPeriodStart(prev, g.period) === per.start && run > 0 ? run + 1 : 1;
      prev = per.start;
      bestStreak = Math.max(bestStreak, run);
      if (run === 3 && !badges.some((b) => b.id === "streak3")) badges.push(badge("streak3", per.metOn));
      if (run === 10 && !badges.some((b) => b.id === "streak10")) badges.push(badge("streak10", per.metOn));
    }
    const firstMet = sorted.find((x) => x.metOn);
    if (firstMet) badges.push(badge("met", firstMet.metOn!));
  } else {
    let run = 0;
    const days = new Set<string>();
    for (const l of inRange) {
      if (g.counts === "days") { if (days.has(l.on)) continue; days.add(l.on); run += 1; } else run += Math.max(0, l.amount);
      if (run * 2 >= g.target && !badges.some((b) => b.id === "half") && g.target >= 2) badges.push(badge("half", l.on));
      if (run >= g.target && !badges.some((b) => b.id === "met")) badges.push(badge("met", l.on));
    }
  }
  // Volume badges.
  {
    let run = 0;
    const days = new Set<string>();
    for (const l of inRange) {
      if (g.counts === "days") { if (days.has(l.on)) continue; days.add(l.on); run += 1; } else run += Math.max(0, l.amount);
      if (run >= 50 && !badges.some((b) => b.id === "fifty")) badges.push(badge("fifty", l.on));
      if (run >= 100 && !badges.some((b) => b.id === "hundred")) badges.push(badge("hundred", l.on));
    }
  }
  badges.sort((a, b) => a.earnedOn.localeCompare(b.earnedOn));

  const value = g.period === "total" ? total : current;
  const end = g.period === "total" ? null : nextPeriodStart(curStart, g.period);
  return {
    current: value, target: g.target, met: value >= g.target, pct: Math.min(100, Math.round((value / g.target) * 100)),
    streak, bestStreak: Math.max(bestStreak, streak), total, badges, left: Math.max(0, g.target - value),
    periodLabel: g.period === "total" ? "so far" : g.period === "day" ? "today" : `this ${g.period}`,
    daysLeftInPeriod: end ? Math.round((toMs(end) - toMs(today)) / DAY) : null,
  };
}

/** "Streak: 4 weeks" words. */
export function streakWords(n: number, period: GoalPeriod): string {
  if (period === "total" || n === 0) return "";
  const unit = period === "day" ? "day" : period;
  return `${n} ${unit}${n === 1 ? "" : "s"} in a row`;
}
