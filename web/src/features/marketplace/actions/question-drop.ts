"use server";
import { change } from "../data/call";
import { id, LOST, say, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function dropQuestion(_: FormResult, f: FormData): Promise<FormResult> {
  const question = id(f, "question");
  if (!question) return say(false, LOST);
  return after(await change("listing_question_drop", { p_question: question }), "The question is off the ad.", `/market/${id(f, "listing")}`);
}
