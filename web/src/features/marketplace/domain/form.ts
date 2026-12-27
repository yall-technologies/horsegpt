// Reading a posted form: trimmed, cut to length, and only what looks right.
export type FormResult = { ok: boolean; message: string } | null;

export const TEXT = { short: 60, line: 120, place: 160, long: 500, body: 1000, page: 4000 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CENTS = 100;

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const id = (f: FormData, k: string) => { const v = f.get(k); return isUuid(v) ? v : null; };
export const text = (f: FormData, k: string, max: number = TEXT.line) => String(f.get(k) ?? "").trim().slice(0, max);
export const ticked = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "1";
/** Whole cents from "$1,250.50"; null when empty or not a price. */
export function cents(f: FormData, k: string): number | null {
  const raw = text(f, k).replace(/[$,\s]/g, "");
  return raw && /^\d+(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * CENTS) : null;
}
export function whole(f: FormData, k: string): number | null {
  const raw = text(f, k).replace(/[,\s]/g, "");
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}
/** The price a person had on the screen, in whole cents, sent back so the database can refuse if it moved. */
export const seenCents = (f: FormData, k: string): number | null => (/^\d{1,12}$/.test(text(f, k)) ? Number(text(f, k)) : null);
export const say = (ok: boolean, message: string): FormResult => ({ ok, message });
export const LOST = "That wasn't found. Refresh the page.";
