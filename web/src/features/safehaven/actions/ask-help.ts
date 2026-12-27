"use server";
import { isState } from "@core/config/states";
import { db } from "@core/data/db";
import { after, saveRow } from "@core/data/rows";
import { say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { FIELD, HORSES_MOST, keysOf, NEED } from "../config/limits";

/** Keeps a private list of what the member needs, and finds the programs that fit. It is sent to nobody. */
export async function askHelp(_: FormResult, f: FormData): Promise<FormResult> {
  const picked = f.getAll("needs"), needs = keysOf(NEED).filter((n) => picked.includes(n)), state = text(f, "state"), horses = whole(f, "horses");
  if (!needs.length) return say(false, "Tick at least one thing you need.");
  if (!isState(state)) return say(false, "Pick your state.");
  if (typedButBad(f, "horses", horses) || (horses ?? 0) > HORSES_MOST) return say(false, "Type how many horses as a number.");
  return after(await saveRow("safehaven_help", null, { owner_id: (await db()).userId, needs, state, horses, story: words(f, "story", FIELD.story) }), "Found what we could. Look below.", "/rescue/help");
}
