"use server";
import { redirect } from "next/navigation";
import type { Words } from "@core/forms/problems";
import { runDoor } from "@core/data/rows";
import { say, text, type FormResult } from "@core/forms/read";
import { CIRCLE_LEAST, FIELD } from "../config/limits";

const WORDS: Words = [[/HG_ADULT/, "An adult has to start a circle. You can join one your linked parent is in."]];
export async function startCircle(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "circle_name", FIELD.circle);
  if (name.length < CIRCLE_LEAST) return say(false, "Give the circle a name.");
  const r = await runDoor<string>("ag_circle_new", { p_name: name }, WORDS);
  if (r.ok) redirect(`/knowledge/open-ag/circles/${r.id}`);
  return say(false, r.error);
}
