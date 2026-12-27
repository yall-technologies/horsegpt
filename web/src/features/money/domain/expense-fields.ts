// Reads the boxes the add and change forms share: day, amount, business part, how paid and which horses pay what.
import { equalSplit } from "../../../../lib/expense-csv.ts";
import { BUSINESS_PCT } from "../config/books-limits";
import { WORDS } from "../config/money-limits";
import { dollars } from "./dollars";
import { centsIn, dayIn, idsIn, oneOf, text } from "./form";
import { PAID_HOW_KEYS, type PaidHow } from "./line";

export type Parts = { animalId: string; cents: number }[];
export type ExpenseFields = { day: string; cents: number; vendor: string | null; notes: string | null; businessPct: number; paidHow: PaidHow | null; parts: Parts };

/** The day and amount every money line needs. latest is the newest day that may be written down. */
export function dayAndAmount(f: FormData, latest: string): { day: string; cents: number } | { problem: string } {
  const day = dayIn(f, "date");
  if (!day || day > latest) return { problem: "Pick the day. It can't be in the future." };
  const cents = centsIn(f, "amount");
  if (!cents) return { problem: "Enter the amount as a number more than 0, like 120.50." };
  return { day, cents };
}

/** allowed: the horses this person may put on a line. Any other id is left out. */
export function expenseFields(f: FormData, latest: string, allowed: ReadonlySet<string>): ExpenseFields | { problem: string } {
  const base = dayAndAmount(f, latest);
  if ("problem" in base) return base;
  const pctText = text(f, "business", WORDS.short);
  const businessPct = pctText === "" ? BUSINESS_PCT : Number(pctText);
  if (!Number.isInteger(businessPct) || businessPct < 0 || businessPct > BUSINESS_PCT) return { problem: "The business part is a whole number from 0 to 100." };
  const ids = idsIn(f, "horse").filter((id) => allowed.has(id));
  let parts: Parts = equalSplit(base.cents, ids).map((s) => ({ animalId: s.id, cents: s.cents }));
  if (ids.length > 1 && f.get("split") === "custom") {
    const typed = ids.map((id) => ({ animalId: id, cents: centsIn(f, `amt_${id}`) }));
    if (typed.some((p) => p.cents === null)) return { problem: "Each horse's part must be a number, like 60.25." };
    parts = typed.map((p) => ({ animalId: p.animalId, cents: p.cents ?? 0 }));
    const sum = parts.reduce((n, p) => n + p.cents, 0);
    if (sum !== base.cents) return { problem: `The parts add up to ${dollars(sum)}, but the bill is ${dollars(base.cents)}. Change the parts so they match.` };
  }
  return { ...base, vendor: text(f, "vendor") || null, notes: text(f, "notes", WORDS.notes) || null, businessPct, paidHow: oneOf(f, "paid_how", PAID_HOW_KEYS), parts };
}
