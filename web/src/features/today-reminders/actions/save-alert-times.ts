"use server";
import { revalidatePath } from "next/cache";
import { saveAlertTimes } from "../data/alert-data";
import { parseAlertTimes } from "../domain/alert-times";
import { type ActionResult } from "../domain/action-result";
import { runAction } from "../services/run-action";

export async function saveAlertTimesAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const p = parseAlertTimes(f);
    if (!p.ok) return p;
    const r = await saveAlertTimes(p.value);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/notifications/settings");
    revalidatePath("/reminders");
    return { ok: true, message: "Saved." };
  });
}
