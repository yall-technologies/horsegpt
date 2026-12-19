"use server";
import { revalidatePath } from "next/cache";
import { addCalendarItem, addReminders } from "@/lib/data/calendar";
import { dismissReminder } from "@/lib/data/barn-team";
import { markDone, snooze } from "@/lib/data/due";
import { addDays, isYmd, todayIn, zonedToUtc } from "@/lib/care-dates";
import { snoozeTo, type Category } from "@/lib/due-rules";
import { getTz } from "@core/config/tz";

export type Result = { ok: boolean; message: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 60) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const CATS: Category[] = ["vaccine", "deworm", "farrier", "dental", "coggins", "medicine", "chore", "gear", "other"];
// Minutes before: the same choices as the add-a-date form.
const WHEN: Record<string, number[]> = { hour: [60], day: [1440], week: [10080], both: [10080, 1440] };
const refresh = () => { for (const p of ["/reminders", "/today", "/calendar", "/care", "/health/shots"]) revalidatePath(p); };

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

/** Mark a due item done: logs the record and rolls the next due date. */
export async function markDoneAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const category = str(f, "category", 12) as Category;
    if (!CATS.includes(category)) return { ok: false, message: "That item is gone. Reload the page." };
    const eventId = str(f, "event", 40), occursAt = str(f, "occurs", 40), horse = str(f, "horse", 40);
    if ((eventId && !isUuid(eventId)) || (horse && !isUuid(horse))) return { ok: false, message: "That item is gone. Reload the page." };
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day it was done. It can't be in the future." };
    const days = Number(str(f, "days", 4));
    const r = await markDone({ eventId: eventId || null, occursAt: occursAt && !Number.isNaN(Date.parse(occursAt)) ? occursAt : null, horseId: horse || null, category,
      title: str(f, "title", 200) || "Care item", date, product: str(f, "product", 120) || null, note: str(f, "note", 300) || null, customDays: Number.isFinite(days) && days > 0 ? Math.min(days, 1500) : null });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: r.id.words };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function snoozeAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const category = str(f, "category", 12) as Category;
    if (!CATS.includes(category)) return { ok: false, message: "That item is gone. Reload the page." };
    const eventId = str(f, "event", 40), horse = str(f, "horse", 40), occurs = str(f, "occurs", 40), starts = str(f, "starts", 40);
    if ((eventId && !isUuid(eventId)) || (horse && !isUuid(horse))) return { ok: false, message: "That item is gone. Reload the page." };
    const n = Number(str(f, "days", 3)) || 1;
    const toYmd = snoozeTo(today, n);
    const r = await snooze({ eventId: eventId || null, occursAt: occurs || null, startsAt: starts || null, horseId: horse || null, category, title: str(f, "title", 200) || "Care item", toYmd, allDay: f.get("allDay") === "1" });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: `Snoozed to ${toYmd}.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** A reminder that is not tied to an existing date: for me (private, no horse) or for one horse. Sets the alert too. */
export async function addOwnReminderAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const title = str(f, "title", 200), date = str(f, "date", 10), time = str(f, "time", 5), about = str(f, "about", 40);
    if (!title) return { ok: false, message: "Type what to remind you about." };
    if (!isYmd(date) || date < today) return { ok: false, message: "Pick today or a day coming up." };
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, message: "That time doesn't look right." };
    const forHorse = about && about !== "me" ? about : null;
    if (forHorse && !isUuid(forHorse)) return { ok: false, message: "Pick who the reminder is for." };
    const when = WHEN[str(f, "when", 8)] ?? [];
    const made = await addCalendarItem({
      animalId: forHorse, area: "calendar", kind: forHorse ? "reminder" : "personal", title, notes: str(f, "notes", 500) || null,
      startsAt: zonedToUtc(date, time || null, tz), allDay: !time, visibility: forHorse ? "shared" : "private",
    });
    if (!made.ok) return { ok: false, message: made.error };
    if (when.length) {
      const r = await addReminders(made.id, time ? when : when.filter((m) => m >= 1440), str(f, "channel", 8) === "email" ? "email" : "app");
      if (!r.ok) return { ok: false, message: `Saved on your calendar, but the alert didn't set: ${r.error}` };
    }
    refresh();
    return { ok: true, message: forHorse ? "Reminder saved for your horse." : "Reminder saved. It's just for you." };
  } catch { return { ok: false, message: OFFLINE }; }
}
