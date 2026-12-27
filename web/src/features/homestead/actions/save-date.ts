"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, pick, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { DATE_KIND, FIELD, keysOf, REPEATS } from "../config/limits";
import { nextYearly } from "../domain/home-days";

const DAY_AT = 8;
export async function saveDate(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), kind = pick(f, "kind", keysOf(DATE_KIND)), typed = day(f, "due_on"), repeats = pick(f, "repeats", keysOf(REPEATS)), amount = cents(f, "amount"), tz = await getTz();
  if (!place || !kind || !repeats) return say(false, LOST);
  if (!typed) return say(false, "Pick a real day.");
  if (typedButBad(f, "amount", amount)) return say(false, "Type the money as a number.");
  const due = repeats === "year" ? nextYearly(typed, todayIn(tz)) : typed;
  return after(await saveRow("homestead_dates", null, {
    place_id: place, kind, title: text(f, "title", FIELD.body) || DATE_KIND[kind], due_on: due, on_day: Number(typed.slice(DAY_AT)), repeats, amount_cents: amount, person_id: id(f, "person_id"), notes: words(f, "notes", FIELD.note), tz,
  }), "Added. It shows in Today and on the calendar.", "/homestead", "/homestead/dates");
}
