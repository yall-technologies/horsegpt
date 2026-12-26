// Two horses or two riders side by side, and what happened when both ran the same class at the same show.
import { placeNumber, type RecordLine } from "./lines.ts";
import { ratesOf, type Rates } from "./form.ts";

export type Meeting<T extends RecordLine = RecordLine> = { a: T; b: T; ahead: "a" | "b" | null };
export type HeadToHead<T extends RecordLine = RecordLine> = { meetings: Meeting<T>[]; a: number; b: number };

const low = (v: string | null) => (v ?? "").trim().toLowerCase();
const classKey = (l: RecordLine) => (l.event_ref && l.class_name ? [l.event_src, l.event_ref, low(l.class_name), low(l.go_round)].join("|") : null);
/** The source's own places decide. Divisions have places of their own, so equal or missing places say nobody was ahead. */
function ahead(a: RecordLine, b: RecordLine): "a" | "b" | null {
  const [x, y] = [placeNumber(a.place), placeNumber(b.place)];
  const [t, u] = [a.time_sec, b.time_sec];
  if (x == null || y == null) return x === y ? null : x == null ? "b" : "a";
  if (t && u && (t < u) !== (x < y)) return null;
  return x === y ? null : x < y ? "a" : "b";
}

export function headToHead<T extends RecordLine>(a: T[], b: T[]): HeadToHead<T> {
  const mine = new Map(a.flatMap((l) => { const k = classKey(l); return k ? [[k, l] as const] : []; }));
  const meetings = new Map<string, Meeting<T>>();
  for (const l of b) {
    const k = classKey(l);
    const other = k ? mine.get(k) : undefined;
    if (k && other && !meetings.has(k)) meetings.set(k, { a: other, b: l, ahead: ahead(other, l) });
  }
  const all = [...meetings.values()].sort((x, y) => (y.a.event_date ?? "").localeCompare(x.a.event_date ?? ""));
  return { meetings: all, a: all.filter((m) => m.ahead === "a").length, b: all.filter((m) => m.ahead === "b").length };
}

export const perRun = (r: Rates) => (r.runs ? r.money / r.runs : null);
export { ratesOf };
