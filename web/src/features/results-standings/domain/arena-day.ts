// W34 and W35 (RS-36, R20, R21): the event day board and arena status, worked out on read. Pure: the program by
// arena (now, on deck, next), the producer's arena status in plain words, riders out and the estimated wait to my
// run from the pace so far, and the distance used by Near me. Nothing here is stored.

export type ScheduleItem = { id: string; label: string; arena: string | null; starts_at: string | null; class_id: string | null };
export type ArenaNow = { arena: string; now: ScheduleItem | null; onDeck: ScheduleItem | null; next: ScheduleItem[] };

// The words the producer's status shows as (statuses are the Events app's: on_time, running_late, drag, break, done).
const ARENA_WORDS: Record<string, { words: string; late: boolean }> = {
  on_time: { words: "On time", late: false },
  running_late: { words: "Running late", late: true },
  drag: { words: "Dragging the arena", late: false },
  break: { words: "On a break", late: false },
  done: { words: "Done for the day", late: false },
};
export const arenaWords = (s: string | null) => (s ? ARENA_WORDS[s] ?? { words: s, late: false } : null);

// Each arena's program in order: what started last is "now", the one after is "on deck", then the next few.
export function programByArena(items: ScheduleItem[], nowIso: string, nextCount: number): ArenaNow[] {
  const by = new Map<string, ScheduleItem[]>();
  for (const it of items) {
    const k = it.arena?.trim() || "Main arena";
    by.set(k, [...(by.get(k) ?? []), it]);
  }
  return [...by.entries()].map(([arena, list]) => {
    const sorted = [...list].sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
    const started = sorted.filter((x) => x.starts_at != null && x.starts_at <= nowIso);
    const now = started.at(-1) ?? null;
    const rest = sorted.slice(now ? sorted.indexOf(now) + 1 : 0);
    return { arena, now, onDeck: rest[0] ?? null, next: rest.slice(1, 1 + Math.max(0, nextCount)) };
  });
}

// Average seconds between the last few postings in a class: the pace of the class so far.
export function paceSeconds(postedAt: string[], sample: number): number | null {
  const t = postedAt.map((x) => Date.parse(x)).filter(Number.isFinite).sort((a, b) => a - b).slice(-Math.max(2, sample));
  if (t.length < 2) return null;
  return (t.at(-1)! - t[0]!) / (t.length - 1) / MS;
}
const MS = 1000;

// Riders ahead of me and the wait it means at the current pace. Null when the draw or the pace isn't known.
export function waitToMyRun(drawPosition: number | null, ridersOut: number, pace: number | null): { ahead: number; seconds: number | null } | null {
  if (drawPosition == null) return null;
  const ahead = Math.max(0, drawPosition - 1 - ridersOut);
  return { ahead, seconds: pace == null ? null : Math.round(ahead * pace) };
}

// Great-circle distance in miles (Near me).
const EARTH_MILES = 3958.8;
const HALF_TURN_DEGREES = 180;
const RAD = Math.PI / HALF_TURN_DEGREES;
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (b.lat - a.lat) * RAD, dLng = (b.lng - a.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}
