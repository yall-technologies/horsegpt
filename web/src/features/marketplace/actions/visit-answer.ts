"use server";
import { change } from "../data/call";
import { id, LOST, say, TEXT, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

const SAID: Record<string, string> = { yes: "You said yes.", no: "You said that time does not work.", called_off: "It is called off." };

export async function answerVisit(_: FormResult, f: FormData): Promise<FormResult> {
  const visit = id(f, "visit");
  const answer = text(f, "answer");
  if (!visit || !SAID[answer]) return say(false, LOST);
  return after(await change("market_visit_answer", { p_visit: visit, p_answer: answer, p_note: text(f, "note", TEXT.body) }), SAID[answer] ?? "", "/market/offers", "/market/parent");
}
