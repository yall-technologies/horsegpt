"use server";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, num, pick, say, text, ticked, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, HIRED_AS, keysOf, PAY_BY } from "../config/limits";

/** Writes a job offer. They only see it once it's sent. */
export async function saveOffer(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), who = id(f, "applicant_id"), title = text(f, "title", FIELD.title), as = pick(f, "worker_type", keysOf(HIRED_AS)), by = pick(f, "pay_by", keysOf(PAY_BY)), rate = cents(f, "rate"), hours = num(f, "hours_week");
  if (!who || !as || !by) return say(false, LOST);
  if (!title) return say(false, "Type the job.");
  if (rate === null) return say(false, "Type the pay as a number.");
  if (typedButBad(f, "hours_week", hours)) return say(false, "Type the hours as a number.");
  const r = await saveRow("crew_offers", row, {
    ...(row ? {} : { applicant_id: who }), title, worker_type: as, pay_by: by, rate_cents: rate, hours_week: hours, starts_on: day(f, "starts_on"), housing: ticked(f, "housing"), terms: words(f, "terms", FIELD.terms),
  }, [[/duplicate key/, "They already have an open offer. Take that one back first."]]);
  return after(r, "Saved. They don't see it until you send it.", "/crew/hiring/[id]");
}
