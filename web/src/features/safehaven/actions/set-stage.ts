"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, pick, say, type FormResult } from "@core/forms/read";
import { PICK_STAGE } from "../config/limits";
import { statusFor } from "../domain/case-state";

/** Moves a horse along. Adopted sets the day it left; passed on stops its check-ins. */
export async function setStage(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), stage = pick(f, "stage", PICK_STAGE);
  if (!row || !stage) return say(false, LOST);
  return after(await saveRow("safehaven_cases", row, {
    stage, status: statusFor(stage), ...(stage !== f.get("was") && { adopted_on: stage === "adopted" ? todayIn(await getTz()) : null }), ...(stage === "passed" && { next_check_on: null }),
  }), "Saved.", "/rescue/office", "/rescue/office/[id]");
}
