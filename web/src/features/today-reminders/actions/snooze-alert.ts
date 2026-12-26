"use server";
import { revalidatePath } from "next/cache";
import { addDays, todayIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { alertTimes, snoozeAlert } from "../data/alert-data";
import { snoozeUntil } from "../domain/alert-times";
import { clip, isUuid } from "../domain/reminder-parse";
import { type ActionResult } from "../domain/action-result";
import { runAction } from "../services/run-action";

const ID_MAX = 40;
const WAIT_MAX = 8;
const MORNING_IF_UNSET = "08:00";

/** An alert that went off comes back later. "tomorrow" and "week" ring at the member's morning hour. */
export async function snoozeAlertAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const id = clip(String(f.get("id") ?? ""), ID_MAX);
    if (!isUuid(id)) return { ok: false, message: "That reminder isn't there any more." };
    const tz = await getTz(), { times } = await alertTimes(), today = todayIn(tz);
    const until = snoozeUntil(clip(String(f.get("wait") ?? ""), WAIT_MAX), Date.now(), (days) => zonedToUtc(addDays(today, days), times?.morningAt ?? MORNING_IF_UNSET, tz));
    if (!until) return { ok: false, message: "Pick how long to wait." };
    const r = await snoozeAlert(id, until);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/reminders");
    return { ok: true, message: "Snoozed. The date itself hasn't moved." };
  });
}
