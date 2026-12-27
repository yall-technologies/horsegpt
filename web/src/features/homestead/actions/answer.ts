"use server";
import { redirect } from "next/navigation";
import { runDoor } from "@core/data/rows";
import { id, LOST, say, ticked, type FormResult } from "@core/forms/read";

/** Says yes or no to joining a household, or leaves one. */
export async function answerHome(_: FormResult, f: FormData): Promise<FormResult> {
  const person = id(f, "id");
  if (!person) return say(false, LOST);
  const r = await runDoor("home_answer", { p_person: person, p_yes: ticked(f, "yes") });
  if (r.ok) redirect("/homestead");
  return say(false, r.error);
}
