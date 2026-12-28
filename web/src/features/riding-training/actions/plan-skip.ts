"use server";
import { NO_SIGNAL, refresh, type FormResult } from "../data/action-shared";
import { saveCheckIn } from "../data/checkins";
import { readCheck } from "../data/plan-check";

export async function planSkipAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const c = await readCheck(f);
    if (!c.ok) return c;
    if (c.before?.status === "done") return { ok: false, message: "That one is marked done. Undo it first." };
    const saved = await saveCheckIn({ planId: c.plan.id, week: c.week, item: c.item, status: "skipped", logId: null, note: null, onDate: c.date });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, message: "Marked skipped." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
