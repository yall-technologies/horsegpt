"use server";
import { restoreCalendarItem } from "../data/calendar-write";
import { isUuid } from "../domain/reminder-parse";
import { GONE, type ActionResult } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

export async function restoreItemAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    if (!isUuid(id)) return GONE;
    const r = await restoreCalendarItem(id);
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: "It's back on the calendar." };
  });
}
