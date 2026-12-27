// Turns the boxes of a form into what the database takes. Pure, unit-tested.
import { dollarsToCents } from "@/lib/booking-core";
import type { QuoteLine } from "./types";

export type FormLike = { get(k: string): unknown; getAll(k: string): unknown[] };
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const text = (f: FormLike, key: string): string => String(f.get(key) ?? "").trim();
export const list = (f: FormLike, key: string): string[] => f.getAll(key).map((v) => String(v).trim()).filter(Boolean);
export const whole = (f: FormLike, key: string): number | null => { const v = text(f, key); return /^\d{1,7}$/.test(v) ? Number(v) : null; };
/** The boxes with these names, as they were typed. */
export const boxes = (f: FormLike, keys: readonly string[]): Record<string, string> => Object.fromEntries(keys.map((k) => [k, text(f, k)]));

export function money(f: FormLike, key: string): Parsed<number | null> {
  const cents = dollarsToCents(text(f, key));
  return cents === "bad" ? { ok: false, error: "Prices are numbers only, like 60 or 45.50." } : { ok: true, value: cents };
}

/** Rows of "what", "qty" and "price" boxes. A row with nothing in it is skipped; half a row is asked about. */
export function quoteLines(f: FormLike): Parsed<QuoteLine[]> {
  const whats = f.getAll("what").map((v) => String(v).trim()), qtys = f.getAll("qty").map(String), prices = f.getAll("price").map(String);
  const lines: QuoteLine[] = [];
  for (const [i, what] of whats.entries()) {
    const price = (prices[i] ?? "").trim();
    if (!what && !price) continue;
    const cents = dollarsToCents(price);
    if (!what || cents === null || cents === "bad") return { ok: false, error: `Line ${i + 1} needs both what it is and a price, like 60 or 45.50.` };
    const qty = Number((qtys[i] ?? "").trim() || "1");
    if (!Number.isInteger(qty) || qty < 1) return { ok: false, error: `Line ${i + 1}: how many has to be a whole number.` };
    lines.push({ what, qty, cents });
  }
  return lines.length ? { ok: true, value: lines } : { ok: false, error: "Add at least one line with a price." };
}
export const linesTotal = (lines: QuoteLine[]): number => lines.reduce((sum, l) => sum + l.qty * l.cents, 0);
