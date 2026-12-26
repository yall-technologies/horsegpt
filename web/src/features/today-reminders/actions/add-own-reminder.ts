"use server";
import { todayIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { addCalendarItem, addReminders } from "../data/calendar-write";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseOwnReminder } from "../domain/reminder-parse";
import { refreshDay } from "../services/refresh-day";
import type { Result } from "./dismiss-reminder";
import { OFFLINE } from "../domain/action-result";

export async function addOwnReminderAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const rules = await loadDaysheetRules();
    const parsed = parseOwnReminder({
      title: String(f.get("title") ?? ""), date: String(f.get("date") ?? ""), time: String(f.get("time") ?? ""),
      about: String(f.get("about") ?? ""), notes: String(f.get("notes") ?? ""), when: String(f.get("when") ?? ""),
      channel: String(f.get("channel") ?? ""), today,
    }, rules);
    if (!parsed.ok) return parsed;
    const v = parsed.value;
    const made = await addCalendarItem({
      animalId: v.horseId, area: "calendar", kind: v.horseId ? "reminder" : "personal", title: v.title, notes: v.notes,
      startsAt: zonedToUtc(v.date, v.time || null, tz), allDay: !v.time, visibility: v.horseId ? "shared" : "private", usualAlert: false,
    });
    if (!made.ok) return { ok: false, message: made.error };
    if (v.minutes.length) {
      const r = await addReminders(made.id, v.minutes, v.channel);
      if (!r.ok) return { ok: false, message: `Saved on your calendar, but the alert didn't set: ${r.error}` };
    }
    refreshDay();
    return { ok: true, message: v.horseId ? "Reminder saved for your horse." : "Reminder saved. It's just for you." };
  } catch { return { ok: false, message: OFFLINE }; }
}
