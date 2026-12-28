import { CENTS, TEXT } from "../config/limits.ts";

// Reading a posted form: trimmed, cut to length, and only what looks right.
export type FormResult = { ok: boolean; message: string; undo?: string } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const id = (f: FormData, k: string) => { const v = f.get(k); return isUuid(v) ? v : null; };
/** Every ticked animal: boxes named the same, or one box holding many ids split by commas. */
export const ids = (f: FormData, k: string) => [...new Set(f.getAll(k).flatMap((v) => String(v).split(",")).filter(isUuid))];
export const text = (f: FormData, k: string, max: number = TEXT.line) => String(f.get(k) ?? "").trim().slice(0, max);
/** A whole number between two limits; null when empty, NaN when it is there but wrong. */
export function whole(f: FormData, k: string, low: number, high: number): number | null {
  const raw = text(f, k).replace(/[,\s]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= low && n <= high ? n : NaN;
}
/** Whole cents from "$1,250.50"; null when empty, NaN when it is not a price. */
export function cents(f: FormData, k: string): number | null {
  const raw = text(f, k).replace(/[$,\s]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * CENTS) : NaN;
}
export const say = (ok: boolean, message: string, undo?: string): FormResult => ({ ok, message, ...(undo ? { undo } : {}) });
/** The id made on the phone for one tap: the same tap sent twice saves once. */
export const tapId = (f: FormData) => id(f, "tap") ?? crypto.randomUUID();
/** " for 12 animals" after a save, nothing for one. */
export const forMany = (n: number) => (n > 1 ? ` for ${headWords(n)}` : "");
export const headWords = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "animal" : "animals"}`;
