"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** The worker says yes to an agreement by typing their name. */
export async function agree(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), name = words(f, "name", FIELD.name);
  if (!row) return say(false, LOST);
  if (!name) return say(false, "Type your name.");
  const r = await runDoor("crew_agreement_yes", { p_id: row, p_name: name }, [[/HG_PARENT_SIGNS/, "You're under 18, so a parent signs this one on paper."], [/HG_STALE/, "That agreement already changed. Refresh the page."]]);
  return after(r, "You agreed. The ones who run the barn have been told.", "/crew/mine", "/crew/people/[id]");
}
