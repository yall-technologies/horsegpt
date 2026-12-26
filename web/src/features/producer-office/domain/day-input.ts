import { NO_TIME_CODES, fmtTime, parseTime } from "@/lib/producer-core";
import { withPenalty } from "./day-penalty.ts";
import type { RunInput, Saved } from "./day-run.ts";

const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)));

export const shownRun = (s: Saved | null) => (!s ? "" : s.code ?? (s.time != null ? fmtTime(s.time) : s.score != null ? String(s.score) : ""));

/** What was typed in a box, as a run to save; or the words that say what is wrong with it. */
export function toRunInput(entry: string, raw: string, how: { mode: "time" | "score"; taps?: number; each?: number; judge?: number }): RunInput | string {
  const t = raw.trim().toUpperCase();
  const judge = how.judge;
  if (!t) return "Type a time or pick a no-time code.";
  const base = { entry, time: null, timeText: null, code: null, score: null, clientUuid: uuid() };
  if (judge == null && NO_TIME_CODES.includes(t)) return { ...base, timeText: t, code: t };
  if (how.mode === "score") {
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) ? { ...base, score: n, ...(judge == null ? {} : { judge }) } : "That isn't a score.";
  }
  const typed = parseTime(t);
  if (typed == null) return "That isn't a time, like 15.234.";
  const time = withPenalty(typed, how.taps ?? 0, how.each ?? 0);
  return { ...base, time, timeText: time.toFixed(3) };
}
