// What a timer sends us, checked before it reaches the database, and what we say when a reading had trouble.
import { eventProblem } from "./problems.ts";

const BYTES_PER_KB = 1024;
const TIMER_BODY_MAX_KB = 64;
export const TIMER_BODY_MAX_BYTES = TIMER_BODY_MAX_KB * BYTES_PER_KB;
/** The show office page, read again after a timer or video change. */
export const OFFICE_PAGE = "/producer/events/[id]";
export const READ_KINDS = ["start", "split", "finish", "reset"] as const;
const MAX_ID = 80;
const MAX_SPLIT = 20;
const WHEN = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

export type TimerRead = { id: string; kind: (typeof READ_KINDS)[number]; split?: number; seconds?: number; at?: string };
export type ParsedReads = { ok: true; reads: TimerRead[] } | { ok: false; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
// A day like February 30 parses in JavaScript but not in the database.
function isWhen(v: unknown): v is string {
  const day = typeof v === "string" ? WHEN.exec(v)?.[1] : undefined;
  if (!day || !Number.isFinite(Date.parse(String(v)))) return false;
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(day);
}

function oneRead(v: unknown): TimerRead | string {
  if (!isObject(v)) return "is not a reading";
  const { id, split, seconds, at } = v;
  const kind = READ_KINDS.find((k) => k === String(v.kind).toLowerCase());
  if (typeof id !== "string" || !id || id.length > MAX_ID) return `needs an "id" of 1 to ${MAX_ID} characters`;
  if (!kind) return `needs a "kind": ${READ_KINDS.join(", ")}`;
  if (split != null && !(typeof split === "number" && Number.isInteger(split) && split >= 0 && split <= MAX_SPLIT)) return `has a "split" that is not a whole number up to ${MAX_SPLIT}`;
  if (seconds != null && !(typeof seconds === "number" && Number.isFinite(seconds))) return 'has "seconds" that is not a number';
  if (at != null && !isWhen(at)) return 'has an "at" that is not a time like 2027-01-09T15:04:05Z';
  return { id, kind, split: split ?? undefined, seconds: seconds ?? undefined, at: at ?? undefined };
}

export function parseTimerBody(raw: string): ParsedReads {
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return { ok: false, error: "The message is not valid JSON." }; }
  if (!isObject(body) || !Array.isArray(body.reads)) return { ok: false, error: 'The message needs a list called "reads".' };
  const reads: TimerRead[] = [];
  for (const [i, v] of body.reads.entries()) {
    const r = oneRead(v);
    if (typeof r === "string") return { ok: false, error: `Reading ${i + 1} ${r}. Nothing was saved.` };
    reads.push(r);
  }
  return { ok: true, reads };
}

/** A saved timer problem in plain words. The database can put its own codes in it. */
export function timerProblem(problem: string): string {
  const unsaved = "The time came in but the run was not saved";
  if (!problem.startsWith(unsaved)) return problem;
  return `${unsaved}. ${eventProblem(problem) ?? "Enter it by hand."}`;
}
