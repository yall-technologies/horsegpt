"use server";
import { redirect } from "next/navigation";
import { isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, refresh, str, type FormResult } from "../data/action-shared";
import { addPlan } from "../data/plans";
import { loadPlanLists } from "../data/plan-lists";
import { ID_CHARS, TITLE_CHARS } from "../config/limits";
import { DAYS_PER_WEEK } from "../domain/measures";
import { MAX_PLAN_ITEMS, cleanItems, findExercise } from "../domain/plan-items";

const DEFAULT_WEEKS = "4";
const MAX_WEEKS = 52;
const ITEMS_CHARS = 60000;
const GOAL_CHARS = 300;
const YMD_CHARS = 10;

export async function addPlanAction(_: FormResult, f: FormData): Promise<FormResult> {
  let id = "";
  try {
    const today = todayIn(await getTz());
    const title = str(f, "title", TITLE_CHARS);
    if (!title) return { ok: false, message: "Give the plan a name, for example 'Spring tune-up'." };
    const subject = str(f, "subject", ID_CHARS) === "rider" ? "rider" : "horse";
    const horse = await checkHorse(subject === "rider" ? "" : str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    const weeks = Number(str(f, "weeks", 2) || DEFAULT_WEEKS);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS) return { ok: false, message: `Pick how many weeks, from 1 to ${MAX_WEEKS}.` };
    const start = str(f, "start", YMD_CHARS) || today;
    if (!isYmd(start)) return { ok: false, message: "Pick a start date." };
    let parsed: unknown;
    try { parsed = JSON.parse(str(f, "items", ITEMS_CHARS) || "[]"); } catch { parsed = []; }
    const raw: unknown[] = Array.isArray(parsed) ? [...parsed] : [];
    // Without JavaScript the form sends one pick per day: day0 .. day6.
    const picks = Array.from({ length: DAYS_PER_WEEK }, (_, day) => ({ day, exercise: str(f, `day${day}`, TITLE_CHARS) })).filter((p) => p.exercise);
    if (picks.length) {
      const { exercises } = await loadPlanLists();
      raw.push(...picks.map((p) => ({ ...p, minutes: findExercise(p.exercise, exercises)?.detail.minutes ?? 0 })));
    }
    if (raw.length > MAX_PLAN_ITEMS) return { ok: false, message: `That's more than ${MAX_PLAN_ITEMS} exercises a week. Take a few out.` };
    const items = cleanItems(raw, "app");
    if (!items.length) return { ok: false, message: "Add at least one exercise to a day." };
    const saved = await addPlan({ animalId: horse.id, subject, title, goal: str(f, "goal", GOAL_CHARS) || null, startsOn: start, weeks, items });
    if (!saved.ok) return { ok: false, message: saved.error };
    id = saved.id;
    refresh();
  } catch { return { ok: false, message: NO_SIGNAL }; }
  redirect(`/ride/plans/${id}?made=1`);
}
