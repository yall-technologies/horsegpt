"use server";
import { revalidatePath } from "next/cache";
import { addReminders } from "@/lib/data/calendar";
import { dismissReminder } from "@/lib/data/barn-team";

export type Result = { ok: boolean; message: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 60) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
// Minutes before: the same choices as the add-a-date form.
const WHEN: Record<string, number[]> = { hour: [60], day: [1440], week: [10080], both: [10080, 1440] };

export async function dismissAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "id", 40);
    if (!isUuid(id)) return { ok: false, message: "That reminder isn't there any more." };
    const r = await dismissReminder(id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/reminders");
    return { ok: true, message: "Dismissed." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function setReminderAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "event", 40), when = WHEN[str(f, "when", 8)];
    if (!isUuid(id)) return { ok: false, message: "Pick a date to be reminded about." };
    if (!when) return { ok: false, message: "Pick when to remind you." };
    const r = await addReminders(id, when, str(f, "channel", 8) === "email" ? "email" : "app");
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/reminders");
    return { ok: true, message: "Reminder set. It shows here when it's time." };
  } catch { return { ok: false, message: OFFLINE }; }
}
