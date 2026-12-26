"use server";
import { redirect } from "next/navigation";
import { isYmd, todayIn } from "@/lib/care-dates";
import { addPlan, type PlanItem } from "../data/plans";
import { EXERCISE_BY_KEY } from "../config/ride-exercises";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, refresh, str, type FormResult } from "../data/action-shared";
import { ID_CHARS, MAX_ITEM_MINUTES, TITLE_CHARS } from "../config/limits";
import { DAYS_PER_WEEK } from "../domain/measures";

const DEFAULT_WEEKS = "4";
const MAX_WEEKS = 52;
const MAX_PLAN_ITEMS = 60;
const ITEMS_CHARS = 20000;
const GOAL_CHARS = 300;
const YMD_CHARS = 10;

// ---- plans --------------------------------------------------------------------
export async function addPlanAction(_: FormResult, f: FormData): Promise<FormResult> {
  let id = "";
  try {
    const today = todayIn(await getTz());
    const title = str(f, "title", TITLE_CHARS);
    if (!title) return { ok: false, message: "Give the plan a name, for example 'Spring tune-up'." };
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    const weeks = Number(str(f, "weeks", 2) || DEFAULT_WEEKS);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS) return { ok: false, message: `Pick how many weeks, from 1 to ${MAX_WEEKS}.` };
    const start = str(f, "start", YMD_CHARS) || today;
    if (!isYmd(start)) return { ok: false, message: "Pick a start date." };
    let parsed: unknown;
    try { parsed = JSON.parse(str(f, "items", ITEMS_CHARS) || "[]"); } catch { parsed = []; }
    const items: PlanItem[] = [];
    // Without JavaScript the form sends one pick per day: day0 .. day6.
    for (let d = 0; d < DAYS_PER_WEEK; d++) {
      const k = str(f, `day${d}`, ID_CHARS);
      if (k && EXERCISE_BY_KEY.has(k)) items.push({ day: d, exercise: k, minutes: EXERCISE_BY_KEY.get(k)!.minutes });
    }
    if (Array.isArray(parsed)) {
      for (const it of parsed as Record<string, unknown>[]) {
        const day = Number(it?.day), ex = String(it?.exercise ?? ""), min = Number(it?.minutes);
        if (!Number.isInteger(day) || day < 0 || day >= DAYS_PER_WEEK || !EXERCISE_BY_KEY.has(ex)) continue;
        items.push({ day, exercise: ex, minutes: Number.isFinite(min) && min >= 0 && min <= MAX_ITEM_MINUTES ? Math.round(min) : EXERCISE_BY_KEY.get(ex)!.minutes });
      }
    }
    if (!items.length) return { ok: false, message: "Add at least one exercise to a day." };
    if (items.length > MAX_PLAN_ITEMS) return { ok: false, message: `That's more than ${MAX_PLAN_ITEMS} exercises a week. Take a few out.` };
    items.sort((a, b) => a.day - b.day);
    const saved = await addPlan({ animalId: horse.id, title, goal: str(f, "goal", GOAL_CHARS) || null, startsOn: start, weeks, items });
    if (!saved.ok) return { ok: false, message: saved.error };
    id = saved.id;
    refresh();
  } catch { return { ok: false, message: NO_SIGNAL }; }
  redirect(`/ride/plans/${id}?made=1`);
}
