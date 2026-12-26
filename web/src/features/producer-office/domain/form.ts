// Reading a posted office form: trimmed, cut to length, and only what looks right.
import { parseMoney } from "@/lib/producer-core";
import type { OfficeResult } from "@/components/producer/office-form";

export type { OfficeResult };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const TEXT = { short: 60, line: 120, long: 500, body: 1000 } as const;

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const id = (f: FormData, k: string) => { const v = f.get(k); return isUuid(v) ? v : null; };
export const ids = (f: FormData, k: string) => f.getAll(k).filter(isUuid);
export const text = (f: FormData, k: string, max: number = TEXT.line) => String(f.get(k) ?? "").trim().slice(0, max);
export const day = (f: FormData, k: string) => { const v = text(f, k); return DAY.test(v) ? v : null; };
export const on = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "1";
/** A plain number typed in a box; null when empty or not a number. */
export function num(f: FormData, k: string): number | null {
  const raw = text(f, k).replace(/[%,\s]/g, "");
  const n = Number(raw);
  return raw && Number.isFinite(n) ? n : null;
}
/** Whole cents from "$1,250.50"; null when empty or not a price. */
export const cents = (f: FormData, k: string) => (text(f, k) ? parseMoney(text(f, k)) : null);
/** "0.5, 0.5, 1" or "10 9 8" as numbers; null when any part isn't one. */
export function numList(f: FormData, k: string): number[] | null {
  const parts = text(f, k, TEXT.long).split(/[;,\s]+/).filter(Boolean).map(Number);
  return parts.length && parts.every(Number.isFinite) ? parts : null;
}
export const said = (ok: boolean, message: string): OfficeResult => ({ ok, message, at: Date.now() });
export const LOST = "That wasn't found. Refresh the page.";
