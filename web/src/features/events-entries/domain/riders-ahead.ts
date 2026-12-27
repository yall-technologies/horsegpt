import type { DrawRow, Entry, EventPage, Live } from "@/lib/data/events-types";
import { SECOND_MS } from "../config/finder.ts";

// Where a member stands in a draw: how many riders are still ahead and about when they run. It is a guess, and the
// screen says so: a posted time always wins, and scratched riders are taken out of the count.
export type MyDraw = { classId: string; className: string; entryId: string; horse: string | null; draw: number; ahead: number | null; upNow: boolean; postedAt: string | null; guessAt: string | null; done: boolean };

const OUT = new Set(["scratched", "cancelled"]);
/** The draw number running now, from the live board: the one "up now", else one past the last posted run. */
export function nowRunning(l: Live, draw: DrawRow[]): number | null {
  const board = l.board ?? [];
  const up = board.find((b) => b.slot === "up_now")?.draw_position;
  if (up != null) return up;
  const next = board.find((b) => b.slot === "on_deck")?.draw_position;
  if (next != null) return next;
  const last = Math.max(0, ...board.filter((b) => b.slot === "result").map((b) => b.draw_position ?? 0));
  return last > 0 ? draw.find((d) => d.draw_position > last && !OUT.has(d.entry_status))?.draw_position ?? null : null;
}

export function myDraws(page: Pick<EventPage, "entries" | "live" | "classes">, runSeconds: number, now: Date): MyDraw[] {
  return page.entries.filter((e): e is Entry & { draw_position: number } => e.draw_position != null && !OUT.has(e.status)).map((e) => {
    const c = page.classes.find((x) => x.id === e.class_id);
    const l = page.live.find((x) => x.classId === e.class_id);
    const draw = l?.draw ?? [];
    const running = l ? nowRunning(l, draw) : null;
    const done = ["results_in", "final"].includes(c?.status ?? "") || Boolean(l?.board?.some((b) => b.slot === "result" && b.draw_position === e.draw_position));
    const upNow = !done && Boolean(l?.board?.some((b) => b.slot === "up_now" && b.draw_position === e.draw_position));
    const from = running ?? 1;
    const ahead = done ? 0 : draw.filter((d) => d.draw_position >= from && d.draw_position < e.draw_position && !OUT.has(d.entry_status)).length;
    const start = running != null ? now.getTime() : c?.starts_at ? Date.parse(c.starts_at) : NaN;
    const guess = done || upNow || e.ride_at || Number.isNaN(start) ? null : new Date(start + ahead * runSeconds * SECOND_MS).toISOString();
    return { classId: e.class_id, className: c?.name ?? "Class", entryId: e.id, horse: e.horse_name, draw: e.draw_position, ahead: draw.length ? ahead : null, upNow, postedAt: e.ride_at, guessAt: guess, done };
  }).sort((a, b) => Number(a.done) - Number(b.done) || (a.ahead ?? a.draw) - (b.ahead ?? b.draw));
}
export const isMineInDraw = (d: DrawRow, classId: string, entries: Entry[]) => entries.some((e) => e.class_id === classId && e.draw_position === d.draw_position && !OUT.has(e.status));
