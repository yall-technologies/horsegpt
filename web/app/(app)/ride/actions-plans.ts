"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isYmd, longDate, todayIn, zonedToUtc } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import {
  addGoal, addLog, addPlan, deleteGoal, deletePlan, getPlan, getUnits, planToCalendar, setGoalDone, setPlanActive, type PlanItem,
} from "@/lib/data/ride";
import { isGoalKind, mondayOf, toMetres, ymdAdd } from "@/lib/ride-core";
import { EXERCISE_BY_KEY, FITNESS_BY_KEY, fitnessWhat } from "@/lib/ride-exercises";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, refresh, str, uuidOrNull, type FormResult } from "./actions-shared";

// ---- goals --------------------------------------------------------------------
export async function addGoalAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const kind = str(f, "kind", 30);
    if (!isGoalKind(kind)) return { ok: false, message: "Pick what kind of goal." };
    const horse = await checkHorse(str(f, "horse", 40));
    if (!horse.ok) return horse;
    const raw = str(f, "target", 12).replace(",", ".");
    let target: number | null = null;
    if (kind !== "custom") {
      const n = Number(raw);
      if (!raw || !Number.isFinite(n) || n <= 0) return { ok: false, message: kind === "run_time" ? "Type the run time to beat, in seconds, for example 16.5." : "Type a number for your target." };
      if (kind === "rides_per_week" && (n > 21 || !Number.isInteger(n))) return { ok: false, message: "Rides a week should be a whole number up to 21." };
      if (kind === "minutes_per_week" && n > 5000) return { ok: false, message: "That's more minutes than a week has for riding. Try a smaller number." };
      if (kind === "run_time" && n > 3600) return { ok: false, message: "Type the run time in seconds, for example 16.5." };
      target = kind === "distance_month" ? Math.round(toMetres(n, await getUnits())) : n;
    }
    const auto = kind === "rides_per_week" ? `Ride ${target} times a week` : kind === "minutes_per_week" ? `${target} minutes a week in the saddle`
      : kind === "run_time" ? `Run under ${target} seconds` : kind === "distance_month" ? `${raw} ${(await getUnits()) === "metric" ? "km" : "miles"} a month` : "";
    const title = str(f, "title", 120) || auto;
    if (!title) return { ok: false, message: "Say what the goal is." };
    const ends = str(f, "ends", 10);
    if (ends && (!isYmd(ends) || ends < today)) return { ok: false, message: "The end date should be today or later." };
    const saved = await addGoal({ animalId: horse.id, kind, title, target, startsOn: today, endsOn: ends || null });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Goal set: ${title}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
export async function goalDoneAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await setGoalDone(id, str(f, "done", 1) !== "0");
  refresh();
}
export async function deleteGoalAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deleteGoal(id);
  refresh();
}

// ---- plans --------------------------------------------------------------------
export async function addPlanAction(_: FormResult, f: FormData): Promise<FormResult> {
  let id = "";
  try {
    const today = todayIn(await getTz());
    const title = str(f, "title", 120);
    if (!title) return { ok: false, message: "Give the plan a name, for example 'Spring tune-up'." };
    const horse = await checkHorse(str(f, "horse", 40));
    if (!horse.ok) return horse;
    const weeks = Number(str(f, "weeks", 2) || "4");
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return { ok: false, message: "Pick how many weeks, from 1 to 52." };
    const start = str(f, "start", 10) || today;
    if (!isYmd(start)) return { ok: false, message: "Pick a start date." };
    let parsed: unknown;
    try { parsed = JSON.parse(str(f, "items", 20000) || "[]"); } catch { parsed = []; }
    const items: PlanItem[] = [];
    // Without JavaScript the form sends one pick per day: day0 .. day6.
    for (let d = 0; d < 7; d++) {
      const k = str(f, `day${d}`, 40);
      if (k && EXERCISE_BY_KEY.has(k)) items.push({ day: d, exercise: k, minutes: EXERCISE_BY_KEY.get(k)!.minutes });
    }
    if (Array.isArray(parsed)) {
      for (const it of parsed as Record<string, unknown>[]) {
        const day = Number(it?.day), ex = String(it?.exercise ?? ""), min = Number(it?.minutes);
        if (!Number.isInteger(day) || day < 0 || day > 6 || !EXERCISE_BY_KEY.has(ex)) continue;
        items.push({ day, exercise: ex, minutes: Number.isFinite(min) && min >= 0 && min <= 300 ? Math.round(min) : EXERCISE_BY_KEY.get(ex)!.minutes });
      }
    }
    if (!items.length) return { ok: false, message: "Add at least one exercise to a day." };
    if (items.length > 60) return { ok: false, message: "That's more than 60 exercises a week. Take a few out." };
    items.sort((a, b) => a.day - b.day);
    const saved = await addPlan({ animalId: horse.id, title, goal: str(f, "goal", 300) || null, startsOn: start, weeks, items });
    if (!saved.ok) return { ok: false, message: saved.error };
    id = saved.id;
    refresh();
  } catch { return { ok: false, message: NO_SIGNAL }; }
  redirect(`/ride/plans/${id}?made=1`);
}

/** Every plan item as a weekly calendar entry, for as many weeks as the plan runs. */
export async function planCalendarAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const tz = await getTz();
    const plan = await getPlan(str(f, "id", 40));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const hn = plan.animal_id ? await getHorse(plan.animal_id) : null;
    const startMon = mondayOf(plan.starts_on);
    const entries = plan.items.map((it) => {
      let first = ymdAdd(startMon, it.day);
      if (first < plan.starts_on) first = ymdAdd(first, 7);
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

/** Log one plan item as done (today, or the day it was planned). */
export async function logPlanItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const plan = await getPlan(str(f, "id", 40));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const it = plan.items[Number(str(f, "item", 3))];
    const ex = it ? EXERCISE_BY_KEY.get(it.exercise) : null;
    if (!it || !ex) return { ok: false, message: "That exercise isn't in the plan any more." };
    const date = str(f, "date", 10);
    const onDate = isYmd(date) && date <= today ? date : today;
    const how = Number(str(f, "how", 1));
    const saved = await addLog({
      animalId: plan.animal_id, kind: it.exercise === "rest-turnout" ? "rest" : "workout", onDate, minutes: it.minutes || (it.exercise === "rest-turnout" ? 0 : ex.minutes),
      what: `${ex.title} (${plan.title})`, howItWent: how >= 1 && how <= 5 ? how : null, notes: null, source: "manual",
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Logged: ${ex.title}, ${longDate(onDate)}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function planActiveAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await setPlanActive(id, str(f, "active", 1) === "1");
  refresh();
}
export async function deletePlanAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deletePlan(id);
  refresh();
  redirect("/ride/plans");
}

// ---- rider fitness ----------------------------------------------------------------
export async function logFitnessAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const p = FITNESS_BY_KEY.get(str(f, "program", 20));
    const s = p?.sessions.find((x) => x.day === Number(str(f, "day", 3)));
    if (!p || !s) return { ok: false, message: "Pick a session from the program." };
    const how = Number(str(f, "how", 1));
    const saved = await addLog({
      animalId: null, kind: "fitness", onDate: today, minutes: s.minutes, what: fitnessWhat(p, s), howItWent: how >= 1 && how <= 5 ? how : null, notes: null, source: "manual",
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Logged: ${p.title}, day ${s.day}. Nice work.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
