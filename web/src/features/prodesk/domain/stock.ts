import { addDays, longDate } from "@/lib/care-dates";
import type { Stock } from "./types";

export const WHYS = [{ code: "got", name: "Took in" }, { code: "used", name: "Used" }, { code: "sold", name: "Sold" }, { code: "wasted", name: "Wasted" }, { code: "counted", name: "Recount: what is there now" }] as const;
export const whyName = (code: string): string => (code === "counted" ? "Recount" : WHYS.find((w) => w.code === code)?.name ?? code);

/** A count, to the three places the log keeps. */
const PLACES = 3;
export const amountWords = (n: number): string => Number(n).toLocaleString("en-US", { maximumFractionDigits: PLACES });

export type Mark = { words: string; tone: "danger" | "warn" | "neutral" };
/** The flags an item wears: out, low, expired, running out, controlled. */
export function stockMarks(s: Stock, today: string, soonDays: number): Mark[] {
  const have = Number(s.on_hand), marks: Mark[] = [];
  if (have <= 0) marks.push({ words: "None left", tone: "danger" });
  else if (s.low_at !== null && have <= Number(s.low_at)) marks.push({ words: "Running low", tone: "warn" });
  if (s.expires_on && s.expires_on < today) marks.push({ words: `Expired ${longDate(s.expires_on)}`, tone: "danger" });
  else if (s.expires_on && s.expires_on <= addDays(today, soonDays)) marks.push({ words: `Expires ${longDate(s.expires_on)}`, tone: "warn" });
  if (s.controlled) marks.push({ words: "Controlled", tone: "neutral" });
  return marks;
}

export const onHand = (s: Pick<Stock, "on_hand" | "unit">): string => `${amountWords(s.on_hand)} ${s.unit}`;

const AMOUNT = /^\d{1,8}(\.\d{1,3})?$/;
/** A typed amount, nothing, or "bad". */
export function amountOf(typed: string): number | null | "bad" {
  const v = typed.replaceAll(",", "").trim();
  if (!v) return null;
  return AMOUNT.test(v) ? Number(v) : "bad";
}
