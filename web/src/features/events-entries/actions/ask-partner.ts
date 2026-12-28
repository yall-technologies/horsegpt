"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, type FormResult } from "../domain/form";

export async function askPartnerAction(_: FormResult, f: FormData): Promise<FormResult> {
  const entry = id(f, "entry"), to = id(f, "to");
  if (!entry) return say(false, LOST);
  if (!to) return say(false, "Pick who to ask.");
  return after(await change("partner_ask", { p_entry: entry, p_to: to }), "Asked. They have to say yes before they're on your team.", ...entryPages(slug(f)));
}
