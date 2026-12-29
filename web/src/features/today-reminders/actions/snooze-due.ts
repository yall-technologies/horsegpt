"use server";
import { shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { snooze } from "../data/due-data";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseSnooze } from "../domain/reminder-parse";
import { refreshDay } from "../services/refresh-day";
import type { Result } from "./dismiss-reminder";
import { OFFLINE } from "../domain/action-result";
import { OFF_NOTE, todayOn } from "../data/today-on";

export async function snoozeAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    if (!(await todayOn())) return { ok: false, message: OFF_NOTE };
    const tz = await getTz(), today = todayIn(tz);
    const rules = await loadDaysheetRules();
    const parsed = parseSnooze({
      category: String(f.get("category") ?? ""), event: String(f.get("event") ?? ""), horse: String(f.get("horse") ?? ""),
      occurs: String(f.get("occurs") ?? ""), starts: String(f.get("starts") ?? ""), days: String(f.get("days") ?? ""),
      title: String(f.get("title") ?? ""), allDay: f.get("allDay") === "1", today,
    }, rules);
    if (!parsed.ok) return parsed;
    const r = await snooze(parsed.value);
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: `Moved to ${shortDate(parsed.value.toYmd, today)}. Your alerts moved with it.` };
  } catch { return { ok: false, message: OFFLINE }; }
}
