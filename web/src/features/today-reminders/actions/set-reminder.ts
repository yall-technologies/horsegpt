"use server";
import { revalidatePath } from "next/cache";
import { addReminders, stopReminders } from "../data/calendar-write";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseSetReminder } from "../domain/reminder-parse";
import type { Result } from "./dismiss-reminder";
import { OFFLINE } from "../domain/action-result";
import { OFF_NOTE, todayOn } from "../data/today-on";

export async function setReminderAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    if (!(await todayOn())) return { ok: false, message: OFF_NOTE };
    const rules = await loadDaysheetRules();
    const parsed = parseSetReminder({ event: String(f.get("event") ?? ""), when: String(f.get("when") ?? ""), channel: String(f.get("channel") ?? "") }, rules);
    if (!parsed.ok) return parsed;
    const { event, minutes, channels } = parsed.value;
    for (const channel of minutes.length ? channels : []) {
      const r = await addReminders(event, minutes, channel);
      if (!r.ok) return { ok: false, message: r.error };
    }
    if (!minutes.length) {
      const r = await stopReminders(event);
      if (!r.ok) return { ok: false, message: r.error };
    }
    revalidatePath("/reminders");
    return { ok: true, message: minutes.length ? "Reminder set. It shows here when it's time." : "Reminders for that date are off." };
  } catch { return { ok: false, message: OFFLINE }; }
}
