"use server";
import { after, runDoor } from "@core/data/rows";
import type { Words } from "@core/forms/problems";
import { id, LOST, say, ticked, type FormResult } from "@core/forms/read";

const WORDS: Words = [[/HG_PARENT/, "Only their linked parent can check this one."]];
/** Checks a chore that pays: yes writes the allowance down, no sends it back to do. */
export async function choreOk(_: FormResult, f: FormData): Promise<FormResult> {
  const chore = id(f, "id"), yes = ticked(f, "yes");
  return chore ? after(await runDoor("home_chore_ok", { p_chore: chore, p_yes: yes }, WORDS), yes ? "Checked. The allowance is written down." : "Sent back to do again.", "/homestead", "/homestead/chores") : say(false, LOST);
}
