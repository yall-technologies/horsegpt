// Reading a posted form: trimmed, cut to length, and only what looks right. One home for every small app's actions.
export type FormResult = { ok: boolean; message: string } | null;

export const TEXT = { short: 40, name: 80, line: 160, place: 300, long: 1000, body: 2000, page: 8000 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_LETTERS = 10; // "2026-01-31"

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const id = (f: FormData, k: string): string | null => { const v = f.get(k); return isUuid(v) ? v : null; };
export const text = (f: FormData, k: string, max: number = TEXT.line): string => String(f.get(k) ?? "").trim().slice(0, max);
/** Text, or null when the box was left empty. */
export const words = (f: FormData, k: string, max: number = TEXT.line): string | null => text(f, k, max) || null;

/** A number from "1,250.5"; null when empty or not a number of zero or more. */
export function num(f: FormData, k: string): number | null {
  const raw = text(f, k, TEXT.short).replace(/[$,%\s]/g, "");
  const n = Number(raw);
  return raw && Number.isFinite(n) && n >= 0 ? n : null;
}
export const whole = (f: FormData, k: string): number | null => { const n = num(f, k); return n === null ? null : Math.round(n); };
/** Whole cents from "$1,250.50". */
export const cents = (f: FormData, k: string): number | null => { const n = num(f, k); return n === null ? null : Math.round(n * 100); };

/** A real calendar day, or null. "2026-02-31" is not one. */
export function day(f: FormData, k: string): string | null {
  const raw = text(f, k, TEXT.short);
  if (!DAY.test(raw)) return null;
  const at = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, DAY_LETTERS) === raw ? raw : null;
}
/** The picked choice when it is one of the list; the first of the list when nothing was posted; null when it was something else. */
export function pick<T extends string>(f: FormData, k: string, list: readonly T[]): T | null {
  const raw = text(f, k, TEXT.name);
  return raw === "" ? list[0] ?? null : list.find((x) => x === raw) ?? null;
}
/** A choice that may be left empty. */
export const maybe = <T extends string>(f: FormData, k: string, list: readonly T[]): T | null => (text(f, k) ? pick(f, k, list) : null);
export const ticked = (f: FormData, k: string): boolean => ["1", "on", "true", "yes"].includes(String(f.get(k) ?? ""));
/** Something was typed but it wasn't usable, so the member is told instead of losing it. */
export const typedButBad = (f: FormData, k: string, read: unknown): boolean => text(f, k) !== "" && read === null;

export const say = (ok: boolean, message: string): FormResult => ({ ok, message });
export const LOST = "That wasn't found. Refresh the page.";
/** A number that may be below zero, like a freezer's temperature. */
export function signed(f: FormData, k: string): number | null {
  const raw = text(f, k, TEXT.short).replace(/[,\s]/g, ""), n = Number(raw);
  return raw && Number.isFinite(n) ? n : null;
}
