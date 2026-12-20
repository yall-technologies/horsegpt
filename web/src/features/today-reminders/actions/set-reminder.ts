"use server";
import { revalidatePath } from "next/cache";
import { addReminders } from "../data/calendar-write";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseSetReminder } from "../domain/reminder-parse";
import type { Result } from "./dismiss-reminder";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

export async function setReminderAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const rules = await loadDaysheetRules();
    const parsed = parseSetReminder({ event: String(f.get("event") ?? ""), when: String(f.get("when") ?? ""), channel: String(f.get("channel") ?? "") }, rules);
    if (!parsed.ok) return parsed;
    const r = await addReminders(parsed.value.event, parsed.value.minutes, parsed.value.channel);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/reminders");
    return { ok: true, message: "Reminder set. It shows here when it's time." };
  } catch { return { ok: false, message: OFFLINE }; }
}
