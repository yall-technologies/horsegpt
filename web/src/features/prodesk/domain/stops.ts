import type { Horse, Person, StopRow, StopStatus, StopView } from "./types";

/** A saved time of day without its seconds. */
export const HOURS_AND_MINUTES = 5;

/** What one stop shows: its own words first, then what the horse or the person on it has. */
export function stopView(s: StopRow, horses: readonly Horse[], people: readonly Person[]): StopView {
  const on = s.horse_ids.flatMap((id) => horses.find((h) => h.id === id) ?? []), who = people.find((p) => p.id === s.person_id);
  const person = who?.name ?? on.find((h) => h.person)?.person ?? null;
  return {
    id: s.id, status: s.status, time: s.starts_at?.slice(0, HOURS_AND_MINUTES) ?? null, note: s.note,
    names: on.map((h) => h.name).join(", ") || person || "Stop",
    person, place: s.place ?? on.find((h) => h.place)?.place ?? null,
    phone: who?.phone ?? on.find((h) => h.phone)?.phone ?? null,
    horses: on.map((h) => ({ id: h.id, name: h.name })),
  };
}

export const STOP_WORDS: Record<StopStatus, string> = { planned: "To do", started: "Started", done: "Done", skipped: "Not there" };

/** A tap on a stop that hasn't reached the server yet. */
export type StopChange = { stop: string; status: StopStatus | "gone" } | { order: string[] };

/** The day as it will look once the waiting taps are sent. */
export function withChanges(stops: readonly StopView[], changes: readonly StopChange[]): StopView[] {
  return changes.reduce<StopView[]>((now, c) => {
    if ("order" in c) return [...now].sort((a, b) => c.order.indexOf(a.id) - c.order.indexOf(b.id));
    const to = c.status;
    return to === "gone" ? now.filter((s) => s.id !== c.stop) : now.map((s) => (s.id === c.stop ? { ...s, status: to } : s));
  }, [...stops]);
}

/** The ids with one stop moved a place up (-1) or down (1). */
export function movedIds(ids: readonly string[], at: number, by: -1 | 1): string[] {
  const next = [...ids], [one] = next.splice(at, 1);
  if (one !== undefined) next.splice(at + by, 0, one);
  return next;
}
