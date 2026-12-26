import { DAY_MS } from "../config/ui.ts";

const day = (d: Date) => d.toLocaleDateString("en-CA");
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const sameDay = (a: string, b: string) => day(new Date(a)) === day(new Date(b));

/** "Today", "Yesterday", or the date, for the line between two days. */
export function dayName(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (day(d) === day(now)) return "Today";
  if (day(d) === day(new Date(now.getTime() - DAY_MS))) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
/** The time a message for later goes out: "Fri, Jan 2, 8:00 AM". */
export const dueText = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** What a date-and-time box wants, in the phone's own time. */
export function boxTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
