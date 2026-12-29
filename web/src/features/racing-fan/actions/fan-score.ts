"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/data/groups";
import { isUuid } from "@/lib/social-core";
import { parseScore } from "@/lib/groups-core";
import type { FormState } from "@/app/(app)/groups/actions";
import { OFF_NOTE, raceOn } from "../data/race-on";

// Judge along: save my score for one run.
export async function scoreAction(_: FormState, form: FormData): Promise<FormState> {
  if (!(await raceOn())) return { error: OFF_NOTE };
  const run = String(form.get("run") ?? "");
  const score = parseScore(form.get("score"));
  if (!isUuid(run)) return { error: "Reload the page and try again." };
  if (score == null) return { error: "Enter a score from 0 to 1000, like 72.5." };
  const r = await call("fan_score_set", { p_result: run, p_score: score });
  if (!r.ok) return { error: r.error };
  revalidatePath("/fan");
  return { done: true };
}
