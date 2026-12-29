"use server";
import { revalidatePath } from "next/cache";
import { isYmd } from "@/lib/care-dates";
import { shortDate, todayIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { getCalendarItem } from "../data/calendar-read";
import { moveCalendarItem } from "../data/calendar-write";
import { moveItem } from "../data/item-done";
import { loadItem } from "../data/item-data";
import { clip } from "../domain/reminder-parse";
import { sameTimeOn } from "../domain/when";
import { GONE, targetOf, type ActionResult } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

const DATE_LEN = 10;

/** Main's move: one day, same time. The calendar form posts only the item and the new day. */
async function moveItemOnMain(f: FormData): Promise<void> {
  const id = String(f.get("id") ?? "").trim();
  const to = String(f.get("to") ?? "").trim();
  const item = await getCalendarItem(id);
  if (!item || !isYmd(to)) return;
  await moveCalendarItem(item, to, await getTz());
  for (const p of ["/today", "/calendar", "/reminders", "/care"]) revalidatePath(p);
}

/** Moves one date to another day, or another day and time. */
export async function moveItemAction(f: FormData): Promise<ActionResult> {
  return runAction(async () => {
    if (!String(f.get("at") ?? "").trim()) {
      const to = String(f.get("to") ?? "").trim();
      if (!isYmd(to)) return { ok: false, message: "Pick a day." };
      await moveItemOnMain(f);
      refreshDay();
      return { ok: true, message: `Moved to ${shortDate(to, todayIn(await getTz()))}.` };
    }
    const t = targetOf(f), to = clip(String(f.get("to") ?? ""), DATE_LEN), time = clip(String(f.get("time") ?? ""), "HH:MM".length);
    if (!t) return GONE;
    if (!isYmd(to)) return { ok: false, message: "Pick a day." };
    const { item } = await loadItem(t.id, t.at);
    if (!item) return GONE;
    const tz = await getTz();
    const r = await moveItem(t.id, item.occursAt, time && !item.allDay ? zonedToUtc(to, time, tz) : sameTimeOn(item.at, to, tz, item.allDay));
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: `Moved to ${shortDate(to, todayIn(tz))}.${item.alerts.length ? " Your alerts moved with it." : ""}` };
  });
}
