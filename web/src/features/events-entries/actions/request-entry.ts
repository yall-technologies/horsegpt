"use server";
import { db } from "@core/data/db";
import { forgetMyEntries } from "@/lib/data/events";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, TEXT, text, type FormResult } from "../domain/form";
import { askedWords, isRequestKind } from "../domain/requests";

export async function requestEntryAction(_: FormResult, f: FormData): Promise<FormResult> {
  const entry = id(f, "entry"), kind = text(f, "kind");
  if (!entry || !isRequestKind(kind)) return say(false, LOST);
  const animal = id(f, "horse"), horse = animal ? "" : text(f, "horse_name"), to = id(f, "to");
  if (kind === "horse" && !animal && !horse) return say(false, "Pick your horse, or type its name.");
  if (kind === "pass" && !to) return say(false, "Pick who to hand it to.");
  const r = await change<string>("entry_request", { p_entry: entry, p_kind: kind, p: { animal_id: animal, horse_name: horse, reg_number: text(f, "reg_number", TEXT.short), to_user: to, reason: text(f, "reason", TEXT.long) } });
  if (r.ok) forgetMyEntries((await db()).userId);
  return after(r, askedWords(kind, r.ok ? r.id : ""), ...entryPages(slug(f)));
}
