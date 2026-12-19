// Telemetry for StatBook (W28, spec Section 10). The measures themselves are rows in horsegpt.telemetry_measures;
// this file names the ones screens add to, sorts a read time into a bucket, and turns the health card rows into lines.
import { READ_MS_BUCKETS, HEALTH } from "../config/limits.ts";

export const TRACKED = [
  "searches", "search_empty", "registry_read_ms", "registry_errors", "horse_views", "rider_views", "public_event_views",
  "chances_views", "planner_adds", "ai_tool_calls", "standings_gap", "dup_money", "offline_queue", "event_day_opens",
  "run_time_error", "leaders_views", "compare_uses", "share_cards", "kudos",
] as const;
export type Tracked = (typeof TRACKED)[number];

/** Bucket name for a read time: "lt100", "lt300", ... or "slower". */
export function readBucket(ms: number): string {
  const edge = READ_MS_BUCKETS.find((b) => ms < b);
  return edge == null ? "slower" : `lt${edge}`;
}

export type HealthRow = { measure: string; label: string; unit: string; how: string; sort: number; dim: string;
  today: number; today_n: number; now_total: number; now_n: number; before_total: number; before_n: number };
export type HealthLine = { measure: string; label: string; unit: string; today: string; now: string; before: string;
  trend: "up" | "down" | "same"; parts: string[] };

const AVERAGED = new Set(["follows_per_member", "trivia_streak", "open_days_week", "run_time_error"]);
const round1 = (x: number) => Math.round(x * HEALTH.tenths) / HEALTH.tenths;
const avg = (t: number, n: number) => (n > 0 ? round1(t / n) : 0);

/** Middle (p50) and slow-end (p95) bucket from bucket counts, as "under 300 ms" words. */
export function percentileBucket(counts: Map<string, number>, share: number): string {
  const order = [...READ_MS_BUCKETS.map((b) => `lt${b}`), "slower"];
  const all = order.reduce((s, k) => s + (counts.get(k) ?? 0), 0);
  if (!all) return "none yet";
  let run = 0;
  for (const k of order) {
    run += counts.get(k) ?? 0;
    if (run / all >= share) return k === "slower" ? `over ${READ_MS_BUCKETS[READ_MS_BUCKETS.length - 1]} ms` : `under ${k.replace("lt", "")} ms`;
  }
  return "none yet";
}

/** One line per measure: today, this period, the period before, the direction and the parts (dims). */
export function healthLines(rows: HealthRow[]): HealthLine[] {
  const by = new Map<string, HealthRow[]>();
  for (const r of rows) by.set(r.measure, [...(by.get(r.measure) ?? []), r]);
  const searches = by.get("searches") ?? [];
  const sum = (rs: HealthRow[], k: "today" | "now_total" | "before_total" | "today_n" | "now_n" | "before_n") => rs.reduce((s, r) => s + Number(r[k]), 0);
  return [...by.values()].sort((a, b) => a[0]!.sort - b[0]!.sort).map((rs) => {
    const h = rs[0]!;
    const word = (t: number, n: number) => (AVERAGED.has(h.measure) ? String(avg(t, n)) : String(t));
    let today = word(sum(rs, "today"), sum(rs, "today_n"));
    let now = word(sum(rs, "now_total"), sum(rs, "now_n"));
    let before = word(sum(rs, "before_total"), sum(rs, "before_n"));
    let parts = rs.filter((r) => r.dim).map((r) => `${r.dim.replace(/[_:]/g, " ")} ${word(Number(r.now_total), Number(r.now_n))}`);
    if (h.measure === "search_empty") {
      const rate = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * HEALTH.percent)}%` : "0%");
      today = rate(sum(rs, "today"), sum(searches, "today")); now = rate(sum(rs, "now_total"), sum(searches, "now_total"));
      before = rate(sum(rs, "before_total"), sum(searches, "before_total"));
    }
    if (h.measure === "registry_read_ms") {
      const counts = new Map(rs.map((r) => [r.dim, Number(r.now_n)]));
      today = `${sum(rs, "today_n")} reads`; now = `${sum(rs, "now_n")} reads`; before = `${sum(rs, "before_n")} reads`;
      parts = [`middle ${percentileBucket(counts, HEALTH.middle)}`, `slowest 5% ${percentileBucket(counts, HEALTH.slowEnd)}`];
    }
    const a = parseFloat(now), b = parseFloat(before);
    const trend = a > b ? "up" : a < b ? "down" : "same";
    return { measure: h.measure, label: h.label, unit: h.unit, today, now, before, trend, parts };
  });
}
