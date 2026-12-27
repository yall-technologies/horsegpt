"use server";
import { redirect } from "next/navigation";
import type { Words } from "@core/forms/problems";
import { runDoor } from "@core/data/rows";
import { say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const WORDS: Words = [[/HG_PARENT/, "Your linked parent has to join this circle first."], [/HG_TOO_MANY/, "This circle is full."]];
/** Joins with a code. A wrong code, a closed circle and too many tries all get the same words, so a code can't be guessed at. */
export async function joinCircle(_: FormResult, f: FormData): Promise<FormResult> {
  const code = text(f, "code", FIELD.code);
  if (!code) return say(false, "Type the code you were given.");
  const r = await runDoor<string | null>("ag_circle_join", { p_code: code }, WORDS);
  if (r.ok && r.id) redirect(`/knowledge/open-ag/circles/${r.id}`);
  return say(false, r.ok ? "That code didn't open a circle. Check it with the person who gave it to you. After many tries, wait until tomorrow." : r.error);
}
