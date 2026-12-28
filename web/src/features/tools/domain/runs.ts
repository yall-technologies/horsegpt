import { need } from "../../../core/data/need.ts";
// Speed-event runs (barrels, poles, goat tying...): time formats, split labels and analysis. Pure, unit-tested.

export type PatternKey = "barrels" | "poles" | "goat tying" | "flags" | "keyhole" | "other";
/** Split buttons the timer shows for each pattern. The last one also stops the clock. Null: free laps. */
export const PATTERNS: { key: PatternKey; label: string; splits: string[] | null }[] = [
  { key: "barrels", label: "Barrels (cloverleaf)", splits: ["Barrel 1", "Barrel 2", "Barrel 3", "Home"] },
  { key: "poles", label: "Pole bending", splits: ["Far pole", "Weave back", "Home"] },
  { key: "goat tying", label: "Goat tying", splits: ["At the goat", "Goat tied"] },
  { key: "flags", label: "Flags", splits: ["First flag", "Second flag", "Home"] },
  { key: "keyhole", label: "Keyhole", splits: ["Turn", "Home"] },
  { key: "other", label: "Something else", splits: null },
];
export const patternOf = (k: string | null | undefined) => PATTERNS.find((p) => p.key === k) ?? null;
export const patternLabel = (k: string | null | undefined) => patternOf(k)?.label ?? (k ? k : "No pattern");
export const splitLabel = (pattern: string | null | undefined, i: number) => patternOf(pattern)?.splits?.[i] ?? `Split ${i + 1}`;

const MS_PER_S = 1000;
const S_PER_MIN = 60;
const LONGEST_MS = 3_600_000;
const HAIR = 1e-6;
const PLACES = { hundredths: 100, thousandths: 1000, padding: 3 };
const RECENT_RUNS = 10;
const TREND_RUNS = 3;
const STEADY_S = 0.005;
export const isRunMs = (ms: number) => Number.isInteger(ms) && ms > 0 && ms <= LONGEST_MS;

type Places = 2 | 3;
const THOUSANDTH_PLACES: Places = 3;
/** 15432 -> "15.432". Hundredths when asked: "15.43". Over a minute: "1:02.50". */
export function formatMs(ms: number, places: Places = THOUSANDTH_PLACES): string {
  if (!Number.isFinite(ms) || ms < 0) return "–";
  const totalS = ms / MS_PER_S;
  const min = Math.floor(totalS / S_PER_MIN);
  const s = totalS - min * S_PER_MIN;
  const factor = places === 2 ? PLACES.hundredths : PLACES.thousandths;
  const sTrunc = Math.floor(s * factor + HAIR) / factor; // clocks truncate, they don't round up
  const sStr = sTrunc.toFixed(places);
  return min > 0 ? `${min}:${sStr.padStart(places + PLACES.padding, "0")}` : sStr;
}
/** "15.432", "15.43", "1:02.5", "62.5 s" -> milliseconds. Null if it isn't a time. */
export function parseTime(text: string): number | null {
  const t = text.trim().replace(/\s*(s|sec|secs|seconds)$/i, "");
  let m = /^(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)$/.exec(t);
  if (m) {
    const s = Number(m[2]);
    if (s >= S_PER_MIN) return null;
    return Math.round((Number(m[1]) * S_PER_MIN + s) * MS_PER_S);
  }
  m = /^(\d{1,4}(?:\.\d{1,3})?)$/.exec(t);
  if (m) {
    const v = Math.round(Number(m[1]) * MS_PER_S);
    return v > 0 && v <= LONGEST_MS ? v : null;
  }
  return null;
}
/** Comma or space separated split times -> ms list (null if any part isn't a time). */
export function parseSplits(text: string): number[] | null {
  const parts = text.split(/[,;\s]+/).filter(Boolean);
  if (!parts.length) return [];
  const out = parts.map(parseTime);
  return out.every((v): v is number => v !== null) ? out : null;
}

export type Run = { id: string; date: string; ms: number; splits: number[] | null; pattern: string | null; horseId: string | null; createdAt?: string };

export type RunStats = {
  count: number; best: Run; average: number; last10: Run[];
  /** Seconds per run over the last 10 (negative = getting faster). Null with fewer than 3 runs. */
  trendPerRun: number | null; trendWords: string;
  bestSplits: number[] | null; slowestSplit: { index: number; avgLossMs: number } | null;
};

/** Least-squares slope of y over x = 0..n-1. */
export function slope(values: number[]): number | null {
  const n = values.length;
  if (n < TREND_RUNS) return null;
  const mx = (n - 1) / 2;
  const my = values.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  values.forEach((y, x) => { num += (x - mx) * (y - my); den += (x - mx) ** 2; });
  return den ? num / den : null;
}

/** Stats for one horse + pattern. Runs in any order. */
export function runStats(runs: Run[]): RunStats | null {
  const valid = runs.filter((r) => Number.isFinite(r.ms) && r.ms > 0);
  if (!valid.length) return null;
  const sorted = [...valid].sort((a, b) => (a.date === b.date ? (a.createdAt ?? "").localeCompare(b.createdAt ?? "") : a.date.localeCompare(b.date)));
  const best = valid.reduce((a, b) => (b.ms < a.ms ? b : a));
  const average = valid.reduce((a, b) => a + b.ms, 0) / valid.length;
  const last10 = sorted.slice(-RECENT_RUNS);
  const sl = slope(last10.map((r) => r.ms));
  const trendPerRun = sl === null ? null : sl / MS_PER_S;
  const trendWords = trendPerRun === null ? "Save 3 or more runs to see a trend."
    : Math.abs(trendPerRun) < STEADY_S ? "Holding steady over the last runs."
    : trendPerRun < 0 ? `Getting faster: about ${Math.abs(trendPerRun).toFixed(2)} s quicker each run.`
    : `Getting slower: about ${trendPerRun.toFixed(2)} s more each run.`;

  // Splits: compare runs that have the same number of splits as the most common count.
  const withSplits = valid.filter((r) => r.splits && r.splits.length > 1);
  let bestSplits: number[] | null = null;
  let slowestSplit: RunStats["slowestSplit"] = null;
  if (withSplits.length) {
    const counts = new Map<number, number>();
    for (const r of withSplits) counts.set(r.splits!.length, (counts.get(r.splits!.length) ?? 0) + 1);
    const len = need([...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0], "[...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]")[0];
    const same = withSplits.filter((r) => r.splits!.length === len);
    bestSplits = Array.from({ length: len }, (_, i) => Math.min(...same.map((r) => r.splits?.[i] ?? Infinity)));
    if (same.length >= 2) {
      const loss = bestSplits.map((b, i) => same.reduce((a, r) => a + ((r.splits![i] ?? 0) - b), 0) / same.length);
      const idx = loss.indexOf(Math.max(...loss));
      slowestSplit = { index: idx, avgLossMs: (loss[idx] ?? 0) };
    }
  }
  return { count: valid.length, best, average, last10, trendPerRun, trendWords, bestSplits, slowestSplit };
}

/** Group runs by horse and pattern ("<horseId|none>::<pattern|none>"). */
export function groupRuns(runs: Run[]): Map<string, Run[]> {
  const m = new Map<string, Run[]>();
  for (const r of runs) {
    const k = `${r.horseId ?? "none"}::${r.pattern ?? "none"}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return m;
}

/**
 * Division ("D") lines: the 1D starts at the fastest time, and each next division starts its own split later. splits is in seconds, one for
 * each line after the first (NBHA: 0.5, 0.5, 0.5 for a 4D; the last can be a full second). Times are compared in milliseconds.
 */
export function divisionBands(fastestMs: number, splits: readonly number[]): { d: number; from: number; to: number | null }[] | null {
  if (!Number.isFinite(fastestMs) || fastestMs <= 0 || !splits.length || splits.some((s) => !(s > 0))) return null;
  const starts = splits.reduce<number[]>((all, s) => [...all, (all[all.length - 1] ?? 0) + Math.round(s * MS_PER_S)], [fastestMs]);
  return starts.map((from, i) => { const next = starts[i + 1]; return { d: i + 1, from, to: next === undefined ? null : next - 1 }; });
}
/** Which D a time lands in (1 is the fastest), or null if it's faster than the fastest time given. */
export function divisionFor(timeMs: number, fastestMs: number, splits: readonly number[]): number | null {
  const bands = divisionBands(fastestMs, splits);
  if (!bands || !Number.isFinite(timeMs) || timeMs < fastestMs) return null;
  return bands.filter((b) => timeMs >= b.from).length;
}

/** Cumulative tap times (ms since start) -> each split's own length. */
export const segmentsFromMarks = (marks: number[]) => marks.map((m, i) => m - (i ? (marks[i - 1] ?? 0) : 0));
