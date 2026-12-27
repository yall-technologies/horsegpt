"use server";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, pick, say, text, ticked, typedButBad, words, type FormResult } from "@core/forms/read";
import { DATE_KIND, FIELD, keysOf } from "../config/limits";

/** Adds a tax, exemption, insurance or permit date to a piece of land. */
export async function saveDate(_: FormResult, f: FormData): Promise<FormResult> {
  const parcel = id(f, "parcel_id"), kind = pick(f, "kind", keysOf(DATE_KIND)), on = day(f, "due_on"), amount = cents(f, "amount");
  if (!parcel || !kind) return say(false, LOST);
  if (!on) return say(false, "Pick the day it's due.");
  if (typedButBad(f, "amount", amount)) return say(false, "Type the amount as a number.");
  const r = await saveRow("acrebook_dates", null, {
    parcel_id: parcel, kind, title: text(f, "title", FIELD.line) || DATE_KIND[kind], due_on: on, amount_cents: amount, every_year: ticked(f, "every_year"), notes: words(f, "notes", FIELD.note), tz: await getTz(),
  });
  return after(r, "The date is saved. It shows in Today and on the calendar.", "/acres", "/acres/[id]");
}
