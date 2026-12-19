"use server";
import { revalidatePath } from "next/cache";
import { isYmd, todayIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { addGoal, addGoalLog, copyPublicGoal, deleteGoal, deleteGoalLog, setGoalPublic, updateGoal, type GoalInput } from "@/lib/data/riding";
import { getTz } from "@core/config/tz";

// Goals: add, change, delete, and log progress. Each returns plain words the screen shows (and reads out).
export type ActionResult = { ok: boolean; message: string; id?: string };

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const PERIODS = ["day", "week", "month", "year", "total"] as const;
const refresh = () => { revalidatePath("/goals"); revalidatePath("/today"); };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

export async function saveGoalAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const today = todayIn(await getTz());
    const title = str(f, "title", 120);
    const target = Math.floor(Number(str(f, "target", 6)));
    const period = str(f, "period", 10) as GoalInput["period"];
    const counts = str(f, "counts", 10) === "days" ? "days" : "times";
    const source = str(f, "source", 10) === "rides" ? "rides" : "manual";
    const horse = str(f, "horse", 40);
    const startsOn = str(f, "starts", 10) || today;
    const endsOn = str(f, "ends", 10) || null;
    if (!title) return { ok: false, message: "Give the goal a name, for example \"Ride 5 days a week\"." };
    if (!Number.isFinite(target) || target < 1 || target > 100000) return { ok: false, message: "Set a target of 1 or more." };
    if (!PERIODS.includes(period)) return { ok: false, message: "Pick how often: a day, week, month, year or in total." };
    if (!isYmd(startsOn) || (endsOn && (!isYmd(endsOn) || endsOn < startsOn))) return { ok: false, message: "Check the dates: the end can't be before the start." };
    if (horse && (!isUuid(horse) || !(await getHorse(horse)))) return { ok: false, message: "That horse isn't on your list." };
    const g: GoalInput = { title, target, period, counts, source, animalId: horse || null, startsOn, endsOn };
    const id = str(f, "id", 40);
    const r = id ? await updateGoal(id, g) : await addGoal(g);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: id ? `Saved changes to "${title}".` : `Added "${title}".`, id: r.id };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function logGoalAction(goalId: string, on: string, amount: number, note: string | null): Promise<ActionResult> {
  try {
    const today = todayIn(await getTz());
    if (!isUuid(goalId)) return { ok: false, message: "That goal is gone." };
    if (!isYmd(on) || on > today) return { ok: false, message: "Pick a day that has already happened." };
    const n = Math.floor(amount);
    if (!(n >= 1 && n <= 10000)) return { ok: false, message: "Log 1 or more." };
    const r = await addGoalLog(goalId, on, n, note?.trim().slice(0, 300) || null);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Logged.", id: r.id };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteGoalLogAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That log is gone." };
    const r = await deleteGoalLog(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteGoalAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That goal is gone." };
    const r = await deleteGoal(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Goal deleted." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// Share a goal as a public program (or take it back to private).
export async function setGoalPublicAction(id: string, isPublic: boolean, about: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That goal is gone." };
    const r = await setGoalPublic(id, isPublic, about.trim().slice(0, 500) || null);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: isPublic ? "Shared. Other members can now find it under Public programs." : "It's private again." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// "Copy to my goals": makes my own copy (my own logs and streak) that credits the author.
export async function copyPublicGoalAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That program is gone." };
    const r = await copyPublicGoal(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Copied to your goals. Find it at the bottom of your goal list above.", id: r.id };
  } catch { return { ok: false, message: OFFLINE }; }
}
