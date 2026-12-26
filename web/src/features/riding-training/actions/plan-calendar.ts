"use server";
import { revalidatePath } from "next/cache";
import { longDate, zonedToUtc } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { getPlan, planToCalendar } from "../data/plans";
import { mondayOf, ymdAdd } from "../domain/ride-core";
import { EXERCISE_BY_KEY } from "../config/ride-exercises";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, refresh, str, type FormResult } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";
import { DAYS_PER_WEEK } from "../domain/measures";

/** Every plan item as a weekly calendar entry, for as many weeks as the plan runs. */
export async function planCalendarAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const tz = await getTz();
    const plan = await getPlan(str(f, "id", ID_CHARS));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const hn = plan.animal_id ? await getHorse(plan.animal_id) : null;
    const startMon = mondayOf(plan.starts_on);
    const entries = plan.items.map((it) => {
      let first = ymdAdd(startMon, it.day);
      if (first < plan.starts_on) first = ymdAdd(first, DAYS_PER_WEEK);
      const ex = EXERCISE_BY_KEY.get(it.exercise);
      return { title: `${ex?.title ?? "Training"}${hn ? `: ${callName(hn)}` : ""}`, firstDate: first, startsAt: zonedToUtc(first, null, tz) };
    });
    const r = await planToCalendar(plan, entries, tz);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/calendar");
    refresh();
    return { ok: true, message: `Added ${r.id} weekly ${r.id === 1 ? "session" : "sessions"} to your calendar for ${plan.weeks} ${plan.weeks === 1 ? "week" : "weeks"}, starting ${longDate(plan.starts_on)}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
