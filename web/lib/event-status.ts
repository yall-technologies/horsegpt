// One place that says where an event stands, so every screen agrees. Date based, no database tag involved:
//   upcoming = it has not started, live = today is inside its dates, finished = its last day has passed.
// "Results in" is only ever said for a finished event that really has results.
import { ymdIn } from "./care-dates.ts";

export type EventPhase = "upcoming" | "live" | "finished";
export type EventWhen = { startsOn: string | null; endsOn?: string | null; resultsCount?: number; resultsFinal?: boolean };
export type EventLabel = { phase: EventPhase; label: string; tone: "teal" | "ok" | "neutral"; resultsIn: boolean };

const dayNum = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export function eventPhase(e: Pick<EventWhen, "startsOn" | "endsOn">, now: Date = new Date()): EventPhase {
  const today = dayNum(now.toISOString());
  const start = e.startsOn ? dayNum(e.startsOn) : null;
  const end = e.endsOn ? dayNum(e.endsOn) : start;
  if (start == null || Number.isNaN(start)) return "finished"; // no dates: nothing to wait for
  if (today < start) return "upcoming";
  if (end != null && today <= end) return "live";
  return "finished";
}

export function eventLabel(e: EventWhen, now: Date = new Date()): EventLabel {
  const phase = eventPhase(e, now);
  if (phase === "upcoming") return { phase, label: "Coming up", tone: "neutral", resultsIn: false };
  if (phase === "live") return { phase, label: "Live now", tone: "teal", resultsIn: false };
  const has = (e.resultsCount ?? 0) > 0 || e.resultsFinal === true;
  if (e.resultsFinal) return { phase, label: "Final results", tone: "ok", resultsIn: true };
  if (has) return { phase, label: "Results in", tone: "ok", resultsIn: true };
  return { phase, label: "Finished", tone: "neutral", resultsIn: false };
}

/** The same label by the calendar day it is where the event is held: evening in the US is already tomorrow in UTC. */
export const eventLabelIn = (e: EventWhen, tz: string, now: Date = new Date()): EventLabel => eventLabel(e, new Date(`${ymdIn(now, tz)}T00:00:00Z`));

/** The event_search status tag (live_now, results_in, closes_in_3d...) made to agree with the dates. */
export function fixedStatusTag(tag: string, e: Pick<EventWhen, "startsOn" | "endsOn">, now: Date = new Date()): string {
  if (tag === "cancelled") return tag;
  const phase = eventPhase(e, now);
  if (phase === "live") return "live_now";
  if (phase === "upcoming") return /^closes_in_\d+d$/.test(tag) ? tag : "upcoming";
  return tag === "final" || tag === "results_in" ? tag : "past";
}
