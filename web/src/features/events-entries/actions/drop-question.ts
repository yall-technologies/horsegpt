"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, slug, type FormResult } from "../domain/form";

export async function dropQuestionAction(_: FormResult, f: FormData): Promise<FormResult> {
  const q = id(f, "id");
  return q ? after(await change("event_question_drop", { p_question: q }), "Question taken down.", `/events/${slug(f)}`) : say(false, LOST);
}
