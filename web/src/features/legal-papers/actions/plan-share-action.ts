"use server";
import { BOXES } from "../config/limits";
import { change } from "../data/call";
import { id as idIn, LOST, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Shares a plan with the member who would take the horse. */
export async function planShareAction(_: FormResult, f: FormData): Promise<FormResult> {
  const plan = idIn(f, "plan"), handle = text(f, "person_handle", BOXES.name);
  if (!plan) return say(false, LOST);
  if (!handle) return say(false, "Search for the member and tap their name.");
  return after(await change("care_plan_share", { p_plan: plan, p_handle: handle }), "Shared. They can read it and answer yes or no.");
}
