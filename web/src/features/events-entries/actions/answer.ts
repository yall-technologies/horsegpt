"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, slug, text, TEXT, type FormResult } from "../domain/form";

export async function answerAction(_: FormResult, f: FormData): Promise<FormResult> {
  const q = id(f, "id"), answer = text(f, "answer", TEXT.body);
  if (!q) return say(false, LOST);
  if (!answer) return say(false, "Type the answer first.");
  return after(await change("event_question_answer", { p_question: q, p_answer: answer }), "Answer posted.", `/events/${slug(f)}`);
}
