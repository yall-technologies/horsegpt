"use server";
import { isYmd, longDate, todayIn } from "@/lib/care-dates";
import { getPlan } from "../data/plans";
import { addLog } from "../data/ride-write";
import { EXERCISE_BY_KEY } from "../config/ride-exercises";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, refresh, str, type FormResult } from "../data/action-shared";
import { ID_CHARS, RATING_MAX } from "../config/limits";

const ITEM_CHARS = 3;
const YMD_CHARS = 10;

/** Log one plan item as done (today, or the day it was planned). */
export async function logPlanItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const plan = await getPlan(str(f, "id", ID_CHARS));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const it = plan.items[Number(str(f, "item", ITEM_CHARS))];
    const ex = it ? EXERCISE_BY_KEY.get(it.exercise) : null;
    if (!it || !ex) return { ok: false, message: "That exercise isn't in the plan any more." };
    const date = str(f, "date", YMD_CHARS);
    const onDate = isYmd(date) && date <= today ? date : today;
    const how = Number(str(f, "how", 1));
    const saved = await addLog({
      animalId: plan.animal_id, kind: it.exercise === "rest-turnout" ? "rest" : "workout", onDate, minutes: it.minutes || (it.exercise === "rest-turnout" ? 0 : ex.minutes),
      what: `${ex.title} (${plan.title})`, howItWent: how >= 1 && how <= RATING_MAX ? how : null, notes: null, source: "manual",
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Logged: ${ex.title}, ${longDate(onDate)}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
