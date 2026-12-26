"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { parseMoney } from "@/lib/csv-results";
import { readLiveFlag } from "@core/policy/live-flag";
import { SIGN_IN, sorry, text } from "../data/member-forms";
import { readGoalKind } from "../domain/goals";

const MOST = 100_000_000;
const LOST_SEASON: ActionResult = { ok: false, message: "That didn't save. Open your season again and try once more." };

/** Sets a goal, changes it, or takes it away when the form asks for that. */
export async function saveGoal(_: ActionResult, f: FormData): Promise<ActionResult> {
  const [kind, season, by] = [readGoalKind(text(f, "kind")), Number(text(f, "season")), text(f, "by")];
  if (!kind || !Number.isInteger(season) || (by !== "rodeo" && by !== "calendar")) return LOST_SEASON;
  if (!(await readLiveFlag("results_goals"))) return { ok: false, message: "Season goals are switched off right now." };
  const drop = text(f, "drop") === "1";
  const target = parseMoney(text(f, "target"));
  if (!drop && (target === null || !Number.isInteger(target) || target < 1 || target > MOST)) return { ok: false, message: "Write the goal as a whole number, like 20 or 5,000." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("result_goal_save", { p_season: season, p_by: by, p_kind: kind, p_target: drop ? null : target });
  if (error?.message.includes("HG_RATE_LIMIT")) return { ok: false, message: "That's as many goals as one season can have. Take one away first." };
  if (error) return sorry("season goal", error);
  revalidatePath("/results/season");
  return { ok: true, message: drop ? "Goal taken away." : "Goal saved. Only you can see it." };
}
