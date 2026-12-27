"use server";
import type { Words } from "@core/forms/problems";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, text, ticked, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const WORDS: Words = [[/HG_BAD_VALUE: reason/, "Say why, in a few more words."]];
/** An admin says yes or no to a partner key. The database checks that they're an admin and logs it. */
export async function answerKey(_: FormResult, f: FormData): Promise<FormResult> {
  const ask = id(f, "id"), yes = ticked(f, "yes");
  if (!ask) return say(false, LOST);
  return after(await runDoor("ag_key_answer", { p_ask: ask, p_yes: yes, p_note: text(f, "note", FIELD.note) }, WORDS), "Answered and logged.", "/knowledge/open-ag", "/studio/open-ag");
}
