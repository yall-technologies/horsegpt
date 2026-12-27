// Reads one field from a form the member sent. Each answers null when it isn't usable, so an action can say which box to fix.
import { CENTS, MAX_AMOUNT_CENTS, WORDS } from "../config/money-limits";

export type Result = { ok: boolean; message: string } | null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const text = (f: FormData, key: string, max: number = WORDS.name) => String(f.get(key) ?? "").trim().slice(0, max);
export const idIn = (f: FormData, key: string): string | null => { const v = text(f, key, WORDS.id); return UUID.test(v) ? v : null; };
export const idsIn = (f: FormData, key: string): string[] => [...new Set(f.getAll(key).map(String))].filter((v) => UUID.test(v));
export const isId = (v: string | null | undefined): v is string => UUID.test(v ?? "");

/** "$1,200.50" -> 120050. null when it isn't an amount from 0 up; an empty box is null too. */
export function centsIn(f: FormData, key: string): number | null {
  const t = text(f, key, WORDS.amount).replace(/[\s$,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * CENTS);
  return c <= MAX_AMOUNT_CENTS ? c : null;
}
export function dayIn(f: FormData, key: string): string | null {
  const v = text(f, key, WORDS.day);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : null;
}
export const oneOf = <T extends string>(f: FormData, key: string, list: readonly T[]): T | null => list.find((x) => x === f.get(key)) ?? null;
/** Cents as they go back in a box: 120050 -> "1200.50". */
export const boxAmount = (cents: number | null | undefined) => (cents == null ? "" : (cents / CENTS).toFixed(2));
