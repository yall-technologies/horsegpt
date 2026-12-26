// Reads the boxes of a form on the server. Limits on length and value are the database's; this only tidies.
import { dollarsToCents } from "@/lib/booking-core";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const text = (f: FormData, key: string): string => String(f.get(key) ?? "").trim();
/** A box that may be left empty: empty means nothing, never "". */
export const maybe = (f: FormData, key: string): string | null => text(f, key) || null;
export const id = (f: FormData, key: string): string | null => { const v = text(f, key); return isId(v) ? v : null; };
export const ticked = (f: FormData, key: string): boolean => ["1", "on", "true"].includes(text(f, key));
export const list = (f: FormData, key: string): string[] => f.getAll(key).map((v) => String(v).trim()).filter(Boolean);
/** Whole number, nothing, or "bad" when it isn't one. */
export function whole(f: FormData, key: string): number | null | "bad" {
  const v = text(f, key).replace(/,/g, "");
  if (!v) return null;
  return /^\d{1,9}$/.test(v) ? Number(v) : "bad";
}
/** Dollars typed in a box as cents, nothing, or "bad". */
export const cents = (f: FormData, key: string): number | null | "bad" => dollarsToCents(text(f, key));
