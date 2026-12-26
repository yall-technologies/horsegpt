import { addDays } from "../../../../lib/care-dates.ts";
import { amount } from "./say.ts";

export type Serviced = { meter: number | null; meter_unit: string; service_every: number | null; service_days: number | null; serviced_at: number | null; serviced_on: string | null };
export type Due = { state: "none" | "fine" | "soon" | "due"; words: string };
const DAY_MS = 86_400_000;
const daysTo = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** When a machine wants its next service, by its meter or by the calendar, whichever comes first. */
export function serviceDue(m: Serviced, today: string, warnDays: number): Due {
  const left = m.service_every && m.meter !== null ? Number(m.serviced_at ?? 0) + Number(m.service_every) - Number(m.meter) : null;
  const on = m.service_days && m.serviced_on ? addDays(m.serviced_on, m.service_days) : null;
  const days = on ? daysTo(today, on) : null;
  if (left === null && days === null) return { state: "none", words: "" };
  const words = [left !== null && (left > 0 ? `${amount(left)} ${m.meter_unit} to go` : `${amount(-left)} ${m.meter_unit} over`), days !== null && (days > 0 ? `${days} days to go` : `${-days} days over`)].filter(Boolean).join(", ");
  if ((left !== null && left <= 0) || (days !== null && days <= 0)) return { state: "due", words };
  return { state: days !== null && days <= warnDays ? "soon" : "fine", words };
}
