"use server";
import { longDate } from "@/lib/care-dates";
import { NO_SIGNAL, refresh, str, type FormResult } from "../data/action-shared";
import { saveCheckIn } from "../data/checkins";
import { readCheck } from "../data/plan-check";
import { loadPlanLists } from "../data/plan-lists";
import { addLog, deleteLog } from "../data/ride-write";
import { RATING_MAX } from "../config/limits";
import { NOTE_CHARS, findExercise, itemTitle } from "../domain/plan-items";
import { logWhat } from "../domain/plan-progress";
import { totalMinutes } from "../domain/sessions";

/** One planned session done: it goes in the training log and is checked in. */
export async function logPlanItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const c = await readCheck(f);
    if (!c.ok) return c;
    if (c.before?.status === "done") return { ok: true, message: "That one is already marked done." };
    const lists = await loadPlanLists(true);
    if (lists.failed) return { ok: false, message: NO_SIGNAL };
    const title = itemTitle(c.it, lists.exercises, lists.sessions);
    const ex = findExercise(c.it.exercise, lists.exercises);
    const session = lists.sessions.find((s) => s.key === c.it.exercise);
    const rest = !c.it.minutes && ex?.detail.minutes === 0;
    const how = Number(str(f, "how", 1));
    const note = str(f, "note", NOTE_CHARS) || null;
    const saved = await addLog({
      animalId: c.plan.animal_id, kind: rest ? "rest" : c.plan.subject === "rider" ? "fitness" : session ? "ride" : "workout", onDate: c.date,
      minutes: rest ? 0 : c.it.minutes || ex?.detail.minutes || totalMinutes(session?.detail.steps) || null,
      what: logWhat(title, c.plan.title), howItWent: how >= 1 && how <= RATING_MAX ? how : null, notes: note, source: "manual", planId: c.plan.id,
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    const checked = await saveCheckIn({ planId: c.plan.id, week: c.week, item: c.item, status: "done", logId: saved.id, note, onDate: c.date });
    if (!checked.ok) {
      await deleteLog(saved.id); // never a log without its check-in
      return { ok: false, message: checked.error };
    }
    refresh();
    return { ok: true, id: saved.id, message: `Done: ${title}, ${longDate(c.date)}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
