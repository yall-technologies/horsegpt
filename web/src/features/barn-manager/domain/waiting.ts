import { addDays, isYmd } from "../../../../lib/care-dates.ts";
import type { FormSpec } from "./spec.ts";

// Barn work a phone can keep with no signal: what each kind carries, and which forms can wait.
export const KINDS = ["feed", "job", "check", "checkHorse", "checkAll", "chore", "turnout", "clock", "form"] as const;
export type WaitingKind = (typeof KINDS)[number];
export const isKind = (s: string): s is WaitingKind => (KINDS as readonly string[]).includes(s);

/** The screens people work from, held on the phone so they open with no signal. */
export const NO_SIGNAL_SCREENS = ["/barn", "/barn/feed", "/barn/checklists", "/barn/horses", "/barn/walk", "/barn/turnout", "/barn/whiteboard", "/barn/team", "/barn/stock"] as const;

/** New rows can wait, because a row sent twice is the same row. A change to a row can't: somebody may have changed it since. */
export const canWait = (spec: FormSpec, changes: boolean) => Boolean(spec.once) || Boolean(spec.table && !changes && !spec.one);

const HOURS = 24;
const HOUR_MS = 3_600_000;
/** The day and moment the work was done, if they make sense and aren't older than the barn's limit. */
export function whenDone(w: { day: string; at: string }, today: string, nowMs: number, hours: number): { day: string; at: string } | null {
  const at = Date.parse(w.at);
  if (!isYmd(w.day) || !Number.isFinite(at)) return null;
  const oldest = addDays(today, -Math.ceil(hours / HOURS));
  if (w.day > today || w.day < oldest || at < nowMs - hours * HOUR_MS) return null;
  return { day: w.day, at: new Date(Math.min(at, nowMs)).toISOString() };
}
export const wordsOf = (args: Record<string, unknown>, key: string): string => (typeof args[key] === "string" ? args[key] : "");
/** A form's boxes, as the phone wrote them down. */
export function boxesOf(args: Record<string, unknown>): FormData | null {
  if (!Array.isArray(args.boxes)) return null;
  const f = new FormData();
  for (const pair of args.boxes as unknown[]) if (Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string") f.append(pair[0], pair[1]);
  return f;
}
