// Quiet hours, the morning summary, and how long a snoozed alert waits. Pure, unit-tested.
import type { Fields } from "./item-form.ts";
import type { ParseFail, ParseOk } from "./reminder-parse.ts";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MINUTE_MS = 60_000;
const WEEK_DAYS = 7;

export type AlertTimesValue = { quietOn: boolean; quietFrom: string; quietTo: string; morningOn: boolean; morningAt: string; morningEmail: boolean };

export function parseAlertTimes(f: Fields): ParseOk<AlertTimesValue> | ParseFail {
  const time = (k: string) => String(f.get(k) ?? "").trim();
  const on = (k: string) => f.get(k) === "1";
  const v = { quietOn: on("quiet_on"), quietFrom: time("quiet_from"), quietTo: time("quiet_to"), morningOn: on("morning_on"), morningAt: time("morning_at"), morningEmail: on("morning_email") };
  if (![v.quietFrom, v.quietTo, v.morningAt].every((t) => TIME.test(t))) return { ok: false, message: "Pick a time in each box." };
  if (v.quietFrom === v.quietTo) return { ok: false, message: "Quiet hours need a start and an end that are different." };
  return { ok: true, value: v };
}

/** When a snoozed alert comes back: a number of minutes, "tomorrow" or "week". null: not one of the choices. */
export function snoozeUntil(wait: string, now: number, morningIn: (days: number) => string): string | null {
  if (wait === "tomorrow") return morningIn(1);
  if (wait === "week") return morningIn(WEEK_DAYS);
  const n = Number(wait);
  return Number.isInteger(n) && n > 0 ? new Date(now + n * MINUTE_MS).toISOString() : null;
}

const NOON = 12;
/** "21:00" as "9:00 PM". */
export function clockWords(hm: string): string {
  const [h = 0, m = 0] = hm.split(":").map(Number);
  return `${h % NOON || NOON}:${String(m).padStart(2, "0")} ${h < NOON ? "AM" : "PM"}`;
}
