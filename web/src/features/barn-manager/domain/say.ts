import { addDays, dayShort, timeIn, ymdIn } from "../../../../lib/care-dates.ts";
import { clockWords } from "../../../../lib/feed-deep.ts";

const CENTS = 100;
const HM = "07:30".length;
export const dollars = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const amount = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
/** "07:30:00" as "7:30 AM", or nothing. */
export const clock = (t: string | null | undefined) => (t ? clockWords(t.slice(0, HM)) : "");
export const count = (n: number, one: string, many = `${one}s`) => `${amount(n)} ${n === 1 ? one : many}`;
/** The parts that are there, with a dot between. */
export const dots = (...parts: (string | number | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");
export const dayWords = (ymd: string, today: string) => (ymd === today ? "Today" : ymd === addDays(today, 1) ? "Tomorrow" : ymd === addDays(today, -1) ? "Yesterday" : dayShort(ymd));
export const whenWords = (iso: string, tz: string, today: string) => `${dayWords(ymdIn(iso, tz), today)} at ${timeIn(iso, tz)}`;
