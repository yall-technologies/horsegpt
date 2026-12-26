"use server";
import { isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { loadAllGoals } from "../data/all-goals";
import { rideList, saveOwnEntry } from "../data/lists";
import { addGoal } from "../data/rider-goals";
import { getUnits } from "../data/units";
import { isGoalKind, toMetres } from "../domain/ride-core";
import { suggestType, whereFor, type GoalTypeEntry } from "../domain/goal-type";
import { sameGoal } from "../domain/same-goal";
import { NO_SIGNAL, checkHorse, refresh, str, type FormResult } from "../data/action-shared";
import { ID_CHARS, TITLE_CHARS } from "../config/limits";
import { revalidatePath } from "next/cache";

const KIND_CHARS = 30;
const TARGET_CHARS = 12;
const TYPE_CHARS = 60;
const YMD_CHARS = 10;
const MAX_RIDES_A_WEEK = 21;
const MAX_MINUTES_A_WEEK = 5000;
const MAX_RUN_SECONDS = 3600;
const OWN = "__own";

export type GoalResult = (NonNullable<FormResult> & { duplicate?: boolean }) | null;

export async function addGoalAction(_: GoalResult, f: FormData): Promise<GoalResult> {
  try {
    const today = todayIn(await getTz());
    const kind = str(f, "kind", KIND_CHARS);
    if (!isGoalKind(kind)) return { ok: false, message: "Pick how it should be counted." };
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    const raw = str(f, "target", TARGET_CHARS).replace(",", ".");
    let target: number | null = null;
    if (kind !== "custom") {
      const n = Number(raw);
      if (!raw || !Number.isFinite(n) || n <= 0) return { ok: false, message: kind === "run_time" ? "Type the run time to beat, in seconds, for example 16.5." : "Type a number for your target." };
      if (kind === "rides_per_week" && (n > MAX_RIDES_A_WEEK || !Number.isInteger(n))) return { ok: false, message: `Rides a week should be a whole number up to ${MAX_RIDES_A_WEEK}.` };
      if (kind === "minutes_per_week" && n > MAX_MINUTES_A_WEEK) return { ok: false, message: "That's more minutes than a week has for riding. Try a smaller number." };
      if (kind === "run_time" && n > MAX_RUN_SECONDS) return { ok: false, message: "Type the run time in seconds, for example 16.5." };
      target = kind === "distance_month" ? Math.round(toMetres(n, await getUnits())) : n;
    }
    const auto = kind === "rides_per_week" ? `Ride ${target} times a week` : kind === "minutes_per_week" ? `${target} minutes a week in the saddle`
      : kind === "run_time" ? `Run under ${target} seconds` : kind === "distance_month" ? `${raw} ${(await getUnits()) === "metric" ? "km" : "miles"} a month` : "";
    const title = str(f, "title", TITLE_CHARS) || auto;
    if (!title) return { ok: false, message: "Say what the goal is." };
    const ends = str(f, "ends", YMD_CHARS);
    if (ends && (!isYmd(ends) || ends < today)) return { ok: false, message: "The end date should be today or later." };

    const picked = str(f, "type", TYPE_CHARS);
    const own = str(f, "own", TYPE_CHARS);
    if (picked === OWN && !own) return { ok: false, message: "Name your own kind of goal." };
    if (str(f, "anyway", 1) !== "1") {
      const open = (await loadAllGoals()).goals.filter((g) => !g.done);
      const twin = open.find((g) => sameGoal({ title, kind, animalId: horse.id }, g));
      if (twin) return { ok: false, duplicate: true, message: `You already have "${twin.title}". Save it anyway if you want both.` };
    }
    const list: GoalTypeEntry[] = (await rideList("goal_type")).rows;
    let type = list.find((e) => e.key === picked) ?? suggestType(picked === OWN ? `${own} ${title}` : title, list);
    if (picked === OWN) {
      const where = whereFor(type);
      const detail = { app: where.app, subject: where.subject, words: [own.toLowerCase()] };
      const entry = await saveOwnEntry("goal_type", own, detail, false);
      if (!entry.ok) return { ok: false, message: entry.error };
      type = { key: entry.id, label: own, detail };
    }
    const where = whereFor(type);
    const saved = await addGoal({ animalId: horse.id, kind, title, target, startsOn: today, endsOn: ends || null, ownerApp: where.app, subject: where.subject, goalType: type?.key ?? null });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    revalidatePath("/goals");
    return { ok: true, id: saved.id, message: `Goal set: ${title}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
