"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, slug, text, TEXT, type FormResult } from "../domain/form";

export async function askAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), body = text(f, "body", TEXT.long);
  if (!event) return say(false, LOST);
  if (!body) return say(false, "Type your question first.");
  return after(await change("event_question_ask", { p_event: event, p_body: body }), "Question posted. You get a notice when it's answered.", `/events/${slug(f)}`);
}
