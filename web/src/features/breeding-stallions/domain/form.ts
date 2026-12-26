// Reads one typed field from a form. Every action here uses these, so the same thing is refused the same way everywhere.
import { CENTS } from "../config/limits";

export type Result = { ok: boolean; message: string } | null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const text = (f: FormData, key: string, max: number): string | null => String(f.get(key) ?? "").trim().slice(0, max) || null;
export const id = (f: FormData, key: string): string | null => { const v = String(f.get(key) ?? "").trim(); return UUID.test(v) ? v : null; };
export const ticked = (f: FormData, key: string) => f.get(key) === "on" || f.get(key) === "true";
/** A whole number, null when left blank, NaN when it isn't one between min and max. */
export const whole = (f: FormData, key: string, min: number, max: number): number | null => {
  const raw = String(f.get(key) ?? "").replace(/,/g, "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
};
/** Dollars typed any usual way, as cents. Null when blank, NaN when it can't be read. */
export const cents = (f: FormData, key: string): number | null => {
  const raw = String(f.get(key) ?? "").replace(/[$,\s]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n < CENTS * CENTS * CENTS * CENTS ? Math.round(n * CENTS) : NaN;
};
export const day = (f: FormData, key: string): string | null => { const v = String(f.get(key) ?? "").trim(); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null; };
export const refuse = (message: string): Result => ({ ok: false, message });
export const NOT_SAVED = "That didn't save. Check what you typed and try again.";
