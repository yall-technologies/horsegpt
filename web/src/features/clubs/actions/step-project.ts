"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

const DONE: Record<string, string> = { hand_in: "Handed in. A leader will look at it.", sign: "Signed.", back: "Sent back." };

export async function stepProject(_: DeskResult, f: FormData): Promise<DeskResult> {
  const book = id(f, "project"), step = text(f, "step"), note = maybe(f, "note"), done = DONE[step];
  if (!book || !done) return STALE;
  if (step === "back" && !note) return wrong("Say what needs fixing.");
  return told(await send("club_project_step", { p_project: book, p_step: step, p_note: note }, CLUB_WORDS), done, "/clubs");
}
