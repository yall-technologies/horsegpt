// Reading a posted form. Every travel action uses these, so a field is cut, checked and turned into null the same way everywhere.
export type FormResult = { ok: boolean; message: string; id?: string } | null;
export const no = (message: string): FormResult => ({ ok: false, message });

const TEXT_MAX = 300;
export const text = (f: FormData, k: string, max = TEXT_MAX) => String(f.get(k) ?? "").trim().slice(0, max);
export const textOrNull = (f: FormData, k: string, max = TEXT_MAX) => text(f, k, max) || null;
export const isUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
export const uuidOrNull = (f: FormData, k: string) => { const v = text(f, k); return isUuid(v) ? v : null; };
/** A real day on the calendar: February 31 is read as March 3, so it has to come back the same. */
export const isDay = (s: string) => {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
  return at !== null && !Number.isNaN(at.getTime()) && at.toISOString().startsWith(s);
};
export const dayOrNull = (f: FormData, k: string) => { const v = text(f, k); return isDay(v) ? v : null; };
export const timeOrNull = (f: FormData, k: string) => { const v = text(f, k); return /^([01]\d|2[0-3]):[0-5]\d/.test(v) ? v : null; };
export const isPhone = (s: string) => /^[0-9+() .-]{7,25}$/.test(s);

/** A number inside the bounds, null when left empty, or "bad". */
export function numberIn(f: FormData, k: string, min: number, max: number, whole = true): number | null | "bad" {
  const raw = text(f, k).replace(/[$,]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return !Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n)) ? "bad" : n;
}
const CENTS = 100, MAX_DOLLARS = 100_000;
/** Dollars as typed, kept as cents. */
export function centsIn(f: FormData, k: string): number | null | "bad" {
  const n = numberIn(f, k, 0, MAX_DOLLARS, false);
  return typeof n === "number" ? Math.round(n * CENTS) : n;
}
export const money = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD", ...(cents % CENTS ? {} : { maximumFractionDigits: 0 }) });
