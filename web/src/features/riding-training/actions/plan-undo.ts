"use server";
import { NO_SIGNAL, refresh, type FormResult } from "../data/action-shared";
import { removeCheckIn } from "../data/checkins";
import { readCheck } from "../data/plan-check";
import { deleteLog } from "../data/ride-write";

/** Takes a check-in back, and the log entry it made. */
export async function planUndoAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const c = await readCheck(f);
    if (!c.ok) return c;
    if (!c.before) return { ok: true, message: "Nothing to undo." };
    if (c.before.log_id) {
      const gone = await deleteLog(c.before.log_id);
      if (!gone.ok) return { ok: false, message: gone.error };
    }
    const removed = await removeCheckIn(c.plan.id, c.week, c.item);
    if (!removed.ok) return { ok: false, message: removed.error };
    refresh();
    return { ok: true, message: "Undone." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
