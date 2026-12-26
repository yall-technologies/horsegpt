"use server";
import { todayIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { clearMissed } from "../data/item-done";
import { GONE, targetOf, type ActionResult } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

/** Something that repeats and was missed: skip every missed day before today, in one tap. */
export async function clearMissedAction(f: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const t = targetOf(f);
    if (!t) return GONE;
    const tz = await getTz();
    const r = await clearMissed(t.id, zonedToUtc(todayIn(tz), "00:00", tz));
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: `Cleared ${r.count} missed ${r.count === 1 ? "day" : "days"}. The next ones stay.` };
  });
}
