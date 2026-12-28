"use server";
import { parseOpenTimes } from "@/lib/booking-core";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { text } from "../domain/form-parts";
import { savePage } from "../data/save-page";

export const saveHours: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  const days = Array.from({ length: 7 }, (_x, d) => f.get(`day_${d}`)).some(Boolean);
  const times = days ? parseOpenTimes(f) : { ok: true as const, times: [] };
  if (!times.ok) return no(times.error);
  return told(await savePage(page, { hours: times.times, tz: text(f, "tz"), hours_note: text(f, "hours_note") }), days ? "Hours saved." : "Hours taken off your page.");
};
