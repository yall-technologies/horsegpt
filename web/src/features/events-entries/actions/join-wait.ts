"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, text, type FormResult } from "../domain/form";

export async function joinWaitAction(_: FormResult, f: FormData): Promise<FormResult> {
  const c = id(f, "class"), horse = id(f, "horse");
  if (!c) return say(false, LOST);
  const r = await change<number>("waitlist_join", { p_class: c, p_animal: horse, p_horse: horse ? null : text(f, "horse_name") || null, p_rider: text(f, "rider_name") || null });
  return after(r, r.ok ? `You're number ${r.id} in line. You get a notice when a spot opens.` : "", ...entryPages(slug(f)));
}
