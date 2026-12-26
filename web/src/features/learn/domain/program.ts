// Pure helpers for programs, the arena drawing and a few lines of words. No runtime imports, so they can be unit tested.
import type { ProgramItem } from "../data/together";

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const GAITS = ["halt", "walk", "jog", "trot", "long trot", "lope", "canter", "gallop", "back up"] as const;
export const ARENA_LETTERS = ["A", "K", "E", "H", "C", "M", "B", "F"] as const;
const SPOT_MAX = 100;

export type ProgramKind = "routine" | "conditioning";
export type Numbered = { n: number; item: ProgramItem };
/** A line while it is being typed. Boxes hold text; the spot is a pair of whole numbers or nothing. */
export type Row = { key: number; day: number; minutes: string; exercise: string; note: string; gait: string; speed: string; letter: string; x: number | null; y: number | null };

export const clampSpot = (v: number) => Math.min(SPOT_MAX, Math.max(0, Math.round(v)));

/** Lines under their day names, Monday first. Each keeps the number it has in the whole program. */
export function byDay(items: ProgramItem[]): { day: string; lines: Numbered[] }[] {
  return DAYS.map((day, d) => ({ day, lines: items.map((item, i) => ({ n: i + 1, item })).filter((l) => Number(l.item.day) === d) }))
    .filter((g) => g.lines.length > 0);
}

/** The lines that have a spot in the arena, with their numbers. */
export function spots(items: Partial<ProgramItem>[]): { n: number; x: number; y: number }[] {
  return items.flatMap((it, i) => (typeof it.x === "number" && typeof it.y === "number" ? [{ n: i + 1, x: clampSpot(it.x), y: clampSpot(it.y) }] : []));
}

export function arenaLabel(items: Partial<ProgramItem>[]): string {
  const marked = spots(items);
  if (!marked.length) return "Arena drawing with no spots marked yet";
  const words = marked.map((s) => {
    const it = items[s.n - 1];
    return `${s.n}${it?.gait ? ` ${it.gait}` : ""}${it?.letter ? ` at ${it.letter}` : ""}`;
  });
  return `Arena drawing with ${marked.length} spot${marked.length === 1 ? "" : "s"}, in order: ${words.join(", ")}`;
}

/** Moves one row up (-1) or down (1). Past either end nothing changes. */
export function moved<T>(rows: T[], from: number, by: number): T[] {
  const to = from + by;
  if (from < 0 || from >= rows.length || to < 0 || to >= rows.length) return rows;
  const out = [...rows];
  const [row] = out.splice(from, 1);
  out.splice(to, 0, row as T);
  return out;
}

export const blankRow = (key: number): Row => ({ key, day: 0, minutes: "", exercise: "", note: "", gait: "", speed: "", letter: "", x: null, y: null });

export const rowsFrom = (items: ProgramItem[]): Row[] => items.map((it, key) => ({
  key, day: Number(it.day), minutes: String(it.minutes), exercise: it.exercise, note: it.note ?? "", gait: it.gait ?? "", speed: it.speed ?? "",
  letter: it.letter ?? "", x: it.x ?? null, y: it.y ?? null,
}));

/** What is sent to be saved: empty boxes left out, and a conditioning plan carries no arena details. */
export function itemsFrom(rows: Row[], kind: ProgramKind): Record<string, string | number>[] {
  return rows.map((r) => {
    const out: Record<string, string | number> = { day: r.day, minutes: Number(r.minutes), exercise: r.exercise.trim() };
    if (r.note.trim()) out.note = r.note.trim();
    if (kind !== "routine") return out;
    if (r.gait) out.gait = r.gait;
    if (r.speed.trim()) out.speed = r.speed.trim();
    if (r.letter) out.letter = r.letter;
    if (r.x !== null && r.y !== null) { out.x = clampSpot(r.x); out.y = clampSpot(r.y); }
    return out;
  });
}

/** The small words after a line: gait, speed, letter. */
export const lineDetail = (it: ProgramItem) => [it.letter ? `at ${it.letter}` : "", it.gait ?? "", it.speed ?? ""].filter(Boolean).join(", ");

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A date with no time ("2027-01-05") as words, the same in every time zone. */
export function dayWords(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

/** What is still to do for a certificate, in words. Empty when nothing is left. */
export function certificateLeft(s: { lessons: number; done: number; quiz: boolean; best_percent: number | null; need_percent: number }): string[] {
  const out: string[] = [];
  const left = s.lessons - s.done;
  if (left > 0) out.push(`Finish ${plural(left, "more lesson")}.`);
  if (s.quiz && (s.best_percent ?? 0) < s.need_percent) {
    out.push(s.best_percent === null ? `Take the quiz and get at least ${s.need_percent}% right.` : `Get at least ${s.need_percent}% on the quiz. Your best so far is ${s.best_percent}%.`);
  }
  return out;
}
