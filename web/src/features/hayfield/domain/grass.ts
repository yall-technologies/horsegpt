// Field arithmetic, with no app imports so it can be tested alone. Days are "2026-05-01".
export type GrassRules = { lbInch: number; leaveIn: number; usePct: number; intakePct: number; horseLb: number };
const FULL = 100, POUNDS_TON = 2000;

/** Days the grass above the leave height feeds these animals; null when something needed is missing. */
export function grassDays(g: { acres: number | null; heightIn: number | null; head: number; lb: number | null }, r: GrassRules): number | null {
  if (!g.acres || g.heightIn === null || g.head < 1) return null;
  const feed = g.acres * Math.max(0, g.heightIn - r.leaveIn) * r.lbInch * (r.usePct / FULL);
  const eatenADay = g.head * (g.lb || r.horseLb) * (r.intakePct / FULL);
  return eatenADay > 0 ? Math.floor(feed / eatenADay) : null;
}

export type Turn = { in_on: string; out_on: string | null };
export type Waits = { done_on: string | null; keep_off_until: string | null; hay_wait_until: string | null };
const later = (days: (string | null)[], today: string) => days.filter((d): d is string => d !== null && d > today).sort().at(-1) ?? null;

/** What a field can be used for today: animals on it, resting until a day, and days the label says to keep off or not to cut. */
export function fieldState(turns: Turn[], jobs: Waits[], rest: number, today: string, plus: (day: string, n: number) => string) {
  const on = turns.some((t) => t.in_on <= today && (!t.out_on || t.out_on > today));
  const lastOut = turns.map((t) => t.out_on).filter((d): d is string => d !== null && d <= today).sort().at(-1);
  const done = jobs.filter((j) => j.done_on !== null);
  return {
    on,
    restUntil: on || !lastOut ? null : later([plus(lastOut, rest)], today),
    keepOff: later(done.map((j) => j.keep_off_until), today),
    hayWait: later(done.map((j) => j.hay_wait_until), today),
  };
}
export type FieldState = ReturnType<typeof fieldState>;

export type Lot = { status: string; tons: number | null; bales: number | null; bale_lb: number | null; gone_on: string | null };
/** Tons from what was typed, or from bales times weight. */
export const lotTons = (l: Lot): number | null => l.tons ?? (l.bales !== null && l.bale_lb !== null ? (l.bales * l.bale_lb) / POUNDS_TON : null);
/** Hay that is made and not used up or sold. `unknown` counts lots with no weight, so a total never hides them. */
export function hayOnHand(lots: Lot[]) {
  const here = lots.filter((l) => l.status === "stored" && !l.gone_on);
  const tons = here.map(lotTons);
  return { tons: tons.reduce<number>((t, n) => t + (n ?? 0), 0), unknown: tons.filter((n) => n === null).length, lots: here.length };
}
export function hayDays(tons: number, head: number, r: Pick<GrassRules, "horseLb" | "intakePct">): number | null {
  return head > 0 && tons > 0 ? Math.floor((tons * POUNDS_TON) / (head * r.horseLb * (r.intakePct / FULL))) : null;
}

export type SkyDay = { date: string; rainPct: number | null; windMph?: number | null };
export type WorkRules = { windLow: number; windHigh: number; rainPct: number; dryDays: number };
export type WorkDay = { date: string; spray: "ok" | "windy" | "still" | "rain" | "unknown"; cut: "ok" | "rain" | "unknown" };
/** For each forecast day: is the wind right to spray, and are there enough dry days in a row from it to cut hay. */
export function workDays(days: SkyDay[], r: WorkRules): WorkDay[] {
  const dry = (d: SkyDay | undefined) => (d?.rainPct == null ? null : d.rainPct <= r.rainPct);
  return days.map((d, i) => {
    const run = Array.from({ length: r.dryDays }, (_, n) => dry(days[i + n]));
    const wind = d.windMph ?? null;
    const spray = dry(d) === false ? "rain" : wind === null || dry(d) === null ? "unknown" : wind > r.windHigh ? "windy" : wind < r.windLow ? "still" : "ok";
    return { date: d.date, spray, cut: run.includes(false) ? "rain" : run.includes(null) ? "unknown" : "ok" };
  });
}
