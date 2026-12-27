"use server";
import { redirect } from "next/navigation";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, maybe, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { CAME, FIELD, keysOf } from "../config/limits";

/** Takes in a horse, or changes its file. Its stage has its own form. */
export async function saveHorse(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), name = text(f, "horse_name", FIELD.name), came = day(f, "intake_on"), fee = cents(f, "fee");
  if (!name) return say(false, "Give the horse a name, even one just for now.");
  if (typedButBad(f, "intake_on", came)) return say(false, "Pick a real day.");
  if (typedButBad(f, "fee", fee)) return say(false, "Type the money as a number.");
  const r = await saveRow("safehaven_cases", row, {
    ...(row ? {} : { owner_id: (await db()).userId, tz: await getTz() }), title: name, horse_name: name, farm_id: id(f, "farm_id"), came_how: maybe(f, "came_how", keysOf(CAME)), came_from: words(f, "came_from", FIELD.from), intake_on: came,
    condition: words(f, "condition", FIELD.condition), foster_id: id(f, "foster_id"), animal_id: id(f, "animal_id"), listing_id: id(f, "listing_id"), fee_cents: fee,
  });
  if (r.ok && !row) redirect(`/rescue/office/${r.id}`);
  return row ? after(r, "Saved.", "/rescue/office", "/rescue/office/[id]") : r.ok ? null : say(false, r.error ?? LOST);
}
