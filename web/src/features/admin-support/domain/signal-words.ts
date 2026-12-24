import { SLOWEST_STEP } from "@core/observability/signal-steps";

const MS = 1000;
const PER = 1000;
const PERCENT = 100;

export type Signals = {
  minutes: number; answers: number; failed: number; crashes: number; busiest_minute: number;
  ok_half_ms: number | null; ok_most_ms: number | null; failed_most_ms: number | null;
  connections: number; connections_max: number; longest_query_s: number;
  limits: Partial<Record<"signal_speed_ms" | "signal_failed_per_1000" | "signal_db_full_percent", number>>;
  areas: { area: string; answers: number | null; failed: number; most_ms: number | null }[];
};

/** "within 0.5 seconds", or "over 8 seconds" for the last step. */
export function speedWords(ms: number | null): string {
  if (ms === null) return "not measured yet";
  return ms >= SLOWEST_STEP ? "over 8 seconds" : `within ${ms / MS} seconds`;
}

export const areaWords = (area: string) => {
  const [kind, name = ""] = area.split(":");
  return kind === "api" ? `Behind the scenes: ${name}` : name === "home" ? "Home page" : `/${name}`;
};

/** Which of the signals is past its limit. A limit that is switched off never warns. */
export function overLimit(s: Signals) {
  const failedPer1000 = s.answers ? (s.failed * PER) / s.answers : 0;
  const full = s.connections_max ? Math.round((s.connections * PERCENT) / s.connections_max) : 0;
  const past = (n: number | null, limit: number | undefined) => n !== null && limit !== undefined && n > limit;
  return {
    full, failedPer1000: Math.round(failedPer1000),
    speed: past(s.ok_most_ms, s.limits.signal_speed_ms), errors: s.crashes > 0 || past(failedPer1000, s.limits.signal_failed_per_1000),
    load: past(full, s.limits.signal_db_full_percent),
  };
}
