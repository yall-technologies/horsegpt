// Cattle and other stock: use totals, rest warnings and age. Pure functions, unit-tested in tests/unit/stock-use.test.mjs.
// The rest rule is our own rule of thumb, not a rulebook: each animal has its own "most runs a day" (default 8),
// and stock used 3 days running is flagged for a rest day. The member can change the limit per animal.

export type UseEntry = { usedOn: string; runs: number };
export type UseWarning = { level: "over" | "near" | "rest"; text: string };

export const DEFAULT_MAX_RUNS = 8;
export const DAYS_BEFORE_REST = 3;

const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Runs per day, newest day first. */
export function runsByDay(log: UseEntry[]): { day: string; runs: number }[] {
  const m = new Map<string, number>();
  for (const e of log) m.set(e.usedOn, (m.get(e.usedOn) ?? 0) + Math.max(0, e.runs | 0));
  return [...m.entries()].map(([day, runs]) => ({ day, runs })).sort((a, b) => b.day.localeCompare(a.day));
}

/** Days in a row with use, counting back from today (or from yesterday when today has none yet). */
export function daysInARow(log: UseEntry[], today: string): number {
  const days = new Set(log.filter((e) => e.runs > 0).map((e) => e.usedOn));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/** Warnings for one animal today: over or near its runs-a-day limit, and a rest day after 3 days running. */
export type RestRules = { restAfter: number; nearShare: number };
const REST_RULES: RestRules = { restAfter: DAYS_BEFORE_REST, nearShare: 0.75 };
export function restWarnings(log: UseEntry[], maxRuns: number, today: string, rules: RestRules = REST_RULES): UseWarning[] {
  const max = maxRuns > 0 ? maxRuns : DEFAULT_MAX_RUNS;
  const todayRuns = runsByDay(log).find((d) => d.day === today)?.runs ?? 0;
  const out: UseWarning[] = [];
  if (todayRuns > max) out.push({ level: "over", text: `${todayRuns} runs today, over its limit of ${max}. Give it a rest.` });
  else if (todayRuns === max) out.push({ level: "over", text: `${todayRuns} runs today: that's its limit of ${max}.` });
  else if (todayRuns >= Math.ceil(max * rules.nearShare)) out.push({ level: "near", text: `${todayRuns} of ${max} runs today.` });
  const streak = daysInARow(log, today);
  if (streak >= rules.restAfter) out.push({ level: "rest", text: `Used ${streak} days in a row. Plan a rest day.` });
  return out;
}

/** Total runs in the last n days (today included). */
export function runsInLast(log: UseEntry[], days: number, today: string): number {
  const from = addDays(today, -(days - 1));
  return log.filter((e) => e.usedOn >= from && e.usedOn <= today).reduce((s, e) => s + Math.max(0, e.runs | 0), 0);
}

/** "8 months", "2 years", "1 year 3 months" from a birth date (YYYY-MM-DD or YYYY-MM). Null when unknown or in the future. */
export function ageText(bornOn: string | null | undefined, today: string): string | null {
  if (!bornOn || !/^\d{4}-\d{2}/.test(bornOn)) return null;
  const [by = 0, bm = 0] = bornOn.split("-").map(Number);
  const [ty = 0, tm = 0, td = 0] = today.split("-").map(Number);
  const bd = bornOn.length >= 10 ? Number(bornOn.slice(8, 10)) : 1;
  let months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0);
  if (months < 0) return null;
  if (months < 1) return "under a month";
  const y = Math.floor(months / 12);
  months -= y * 12;
  const ys = y ? `${y} year${y === 1 ? "" : "s"}` : "";
  const ms = months ? `${months} month${months === 1 ? "" : "s"}` : "";
  return [ys, ms].filter(Boolean).join(" ");
}

export const STOCK_KINDS = [["cattle", "Cattle"], ["goat", "Goat"], ["sheep", "Sheep"], ["pig", "Pig"], ["chicken", "Chicken"], ["duck", "Duck"], ["turkey", "Turkey"],
  ["llama", "Llama"], ["alpaca", "Alpaca"], ["rabbit", "Rabbit"], ["dog", "Dog"], ["cat", "Cat"], ["other", "Other (type it in)"]] as const;
export const STOCK_USES = [
  ["roping", "Roping"], ["team_roping", "Team roping"], ["tie_down", "Tie-down roping"], ["breakaway", "Breakaway"],
  ["steer_wrestling", "Steer wrestling"], ["cutting", "Cutting"], ["penning", "Team penning"], ["sorting", "Ranch sorting"],
  ["goat_tying", "Goat tying"], ["breeding", "Breeding"], ["other", "Other"],
] as const;
export const STOCK_SEXES = [
  ["steer", "Steer"], ["heifer", "Heifer"], ["cow", "Cow"], ["bull", "Bull"], ["wether", "Wether"], ["doe", "Doe"],
  ["buck", "Buck"], ["ewe", "Ewe"], ["ram", "Ram"], ["male", "Male"], ["female", "Female"], ["other", "Other"],
] as const;
export const STOCK_STATUSES = [["active", "In use"], ["resting", "Resting"], ["sold", "Sold"], ["retired", "Retired"], ["died", "Died"]] as const;

export const labelOf = (list: readonly (readonly [string, string])[], v: string | null | undefined) => list.find(([k]) => k === v)?.[1] ?? null;
export const isOneOf = (list: readonly (readonly [string, string])[], v: string) => list.some(([k]) => k === v);

/** What to show for an animal's type: the typed name for "Other", else the list label. */
export const kindText = (kind: string, other?: string | null) => (kind === "other" && other?.trim() ? other.trim() : labelOf(STOCK_KINDS, kind) ?? kind);
