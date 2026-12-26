"use server";
import { db } from "@core/data/db";
import { forgetMyEntries } from "@/lib/data/events";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, text, type FormResult } from "../domain/form";

export async function answerPartnerAction(_: FormResult, f: FormData): Promise<FormResult> {
  const ask = id(f, "id"), yes = f.get("yes") === "1", horse = id(f, "horse");
  if (!ask) return say(false, LOST);
  const r = await change("partner_answer", { p_id: ask, p_yes: yes, p_animal: horse, p_horse: horse ? null : text(f, "horse_name") || null, p_rider: text(f, "rider_name") || null, p_agreed: f.get("agree") === "1" });
  if (r.ok) forgetMyEntries((await db()).userId);
  return after(r, yes ? "You're in as their partner. Your entry is below." : "Told them no.", ...entryPages(slug(f)));
}
