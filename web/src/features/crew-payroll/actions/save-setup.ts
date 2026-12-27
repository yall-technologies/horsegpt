"use server";
import { after, saveRow } from "@core/data/rows";
import { isState } from "@core/config/states";
import { id, pick, say, text, type FormResult } from "@core/forms/read";
import { keysOf, WEEK_DAY, WORK_KIND } from "../config/limits";

/** The state, the kind of work and the first day of the work week, which overtime goes by. */
export async function saveSetup(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), state = text(f, "work_state"), kind = pick(f, "work_kind", keysOf(WORK_KIND)), week = pick(f, "week_starts", Object.keys(WEEK_DAY));
  if (!isState(state)) return say(false, "Pick the state the work is done in.");
  if (!text(f, "work_kind") || !kind) return say(false, "Pick the kind of work.");
  const r = await saveRow("crew_setup", row, { ...(row ? {} : { barn_id: id(f, "barn_id") }), work_state: state, work_kind: kind, week_starts: Number(week ?? 0) });
  return after(r, "Saved. A pay run you already started changes when you press Work it out again.", "/crew", "/crew/pay-run");
}
