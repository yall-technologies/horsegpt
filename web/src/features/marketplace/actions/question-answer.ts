"use server";
import { change } from "../data/call";
import { id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function answerQuestion(_: FormResult, f: FormData): Promise<FormResult> {
  const question = id(f, "question");
  if (!question) return say(false, LOST);
  return after(await change("listing_question_answer", { p_question: question, p_answer: text(f, "answer", TEXT.body) }),
    "Your answer is on the ad.", `/market/${id(f, "listing")}`);
}
