"use server";
import type { Undo } from "../domain/action-result";
import { reopenItem } from "../data/item-done";
import { isUuid } from "../domain/reminder-parse";
import { GONE, type ActionResult } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

export async function undoDoneAction(u: Undo): Promise<ActionResult> {
  return runAction(async () => {
    if (!isUuid(u.id)) return GONE;
    const r = await reopenItem(u);
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: "It's back on your list." };
  });
}
