import { longDate } from "@/lib/care-dates";
import { formatMs } from "@/lib/tools/runs";
import type { RunCard } from "../../domain/run-types";

/** One run in a few words, for a picker or a heading. */
export function runLabel(r: RunCard): string {
  const ms = r.official_ms ?? r.video_ms;
  return [r.horse_name ?? "No horse", longDate(r.run_on), r.arena, ms === null ? null : formatMs(ms)].filter(Boolean).join(" · ");
}
