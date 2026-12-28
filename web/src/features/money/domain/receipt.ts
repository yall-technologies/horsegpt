// Checks what the model says it read off a receipt. Every value is checked on its own: one that doesn't fit is
// dropped, never guessed. Words on a receipt are only ever words in a box, so text giving orders does nothing.
import { z } from "zod";

/** The shape the model is asked for. */
export const ReceiptAnswer = z.object({
  vendor: z.string().nullable().catch(null), date: z.string().nullable().catch(null), total: z.number().nullable().catch(null),
  category: z.string().nullable().catch(null), items: z.array(z.string()).nullable().catch(null), unsure: z.array(z.string()).nullable().catch(null),
});

const Vendor = z.string().transform((s) => s.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()).pipe(z.string().min(1));
const Day = z.iso.date();
const Total = z.number().positive().finite();

export type ReceiptStart = { day?: string; amount?: string; vendor?: string; categoryId?: string };
export type ReceiptFields = { start: ReceiptStart; check: string[] };
export type ReceiptRules = { today: string; maxCents: number; maxVendor: number; categories: { id: string; key: string }[] };

const WORDS = { vendor: "Paid to", date: "Day", total: "Amount", category: "Category" } as const;
type Field = keyof typeof WORDS;
const PER_DOLLAR = 100;

/** The boxes to fill in and which ones the member should look at: left empty, or read but not sure. */
export function checkReceipt(raw: unknown, rules: ReceiptRules): ReceiptFields {
  const a = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const start: ReceiptStart = {};
  const vendor = Vendor.safeParse(a.vendor);
  if (vendor.success) start.vendor = vendor.data.slice(0, rules.maxVendor);
  const day = Day.safeParse(a.date);
  if (day.success && day.data <= rules.today) start.day = day.data;
  const total = Total.safeParse(a.total);
  if (total.success) {
    const cents = Math.round(total.data * PER_DOLLAR);
    if (cents > 0 && cents <= rules.maxCents) start.amount = (cents / PER_DOLLAR).toFixed(2);
  }
  const category = rules.categories.find((c) => c.key === a.category);
  if (category) start.categoryId = category.id;
  const unsure = Array.isArray(a.unsure) ? a.unsure : [];
  const got: Record<Field, boolean> = { vendor: !!start.vendor, date: !!start.day, total: !!start.amount, category: !!start.categoryId };
  const check = (Object.keys(WORDS) as Field[]).filter((k) => !got[k] || unsure.includes(k)).map((k) => WORDS[k]);
  return { start, check };
}
