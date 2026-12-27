"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, pick, say, type FormResult } from "@core/forms/read";
import { keysOf, MOVE_TO } from "../config/limits";

/** Moves somebody to another stage of hiring. */
export async function moveStage(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), stage = pick(f, "stage", keysOf(MOVE_TO));
  if (!row || !stage) return say(false, LOST);
  return after(await runDoor("crew_stage", { p_id: row, p_stage: stage }, [[/HG_HIRED/, "They are already on your crew."], [/HG_OPEN_OFFER/, "Take back the offer first."]]), "Moved.", "/crew/hiring", "/crew/hiring/[id]");
}
