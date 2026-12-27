"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** The person who got the offer says yes or no. The button they press carries the answer. */
export async function answerOffer(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), answer = text(f, "answer");
  if (!row || !["yes", "no"].includes(answer)) return say(false, LOST);
  const r = await runDoor("crew_offer_answer", { p_id: row, p_yes: answer === "yes", p_note: words(f, "note", FIELD.answer) }, [[/HG_STALE/, "That offer already changed. Refresh the page."]]);
  return after(r, answer === "yes" ? "You said yes. They've been told." : "You said no. They've been told.", "/crew/mine", "/crew/hiring/[id]");
}
