import { priceText } from "@/lib/booking-core";

const MINUTES_AN_HOUR = 60;

export function hoursText(minutes: number): string {
  const h = Math.round((minutes / MINUTES_AN_HOUR) * 100) / 100;
  return h === 1 ? "1 hour" : `${h.toLocaleString("en-US")} hours`;
}
/** Money with zero shown as $0, not "Free". */
export const money = (cents: number): string => (cents ? priceText(cents) ?? "$0" : "$0");
/** Hours typed in a box ("1.5") as minutes, nothing, or "bad". */
export function minutesFrom(typed: string): number | null | "bad" {
  if (!typed) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(typed) || Number(typed) <= 0) return "bad";
  return Math.max(1, Math.round(Number(typed) * MINUTES_AN_HOUR));
}
