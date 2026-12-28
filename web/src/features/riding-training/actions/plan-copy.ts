"use server";
import { redirect } from "next/navigation";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { copyPlan } from "../data/plan-library";
import { ID_CHARS } from "../config/limits";

export async function planCopyAction(_: FormResult, f: FormData): Promise<FormResult> {
  let id = "";
  try {
    const plan = uuidOrNull(str(f, "id", ID_CHARS));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    const saved = await copyPlan(plan, horse.id, todayIn(await getTz()));
    if (!saved.ok) return { ok: false, message: saved.error };
    id = saved.id;
    refresh();
  } catch { return { ok: false, message: NO_SIGNAL }; }
  redirect(`/ride/plans/${id}?made=1`);
}
