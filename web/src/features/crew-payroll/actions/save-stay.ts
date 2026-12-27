"use server";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, say, typedButBad, type FormResult } from "@core/forms/read";

/** Who lives where, from when, and what they pay for it a month. */
export async function saveStay(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), house = id(f, "housing_id"), crew = id(f, "crew_id"), from = day(f, "from_on"), to = day(f, "to_on"), charge = cents(f, "charge");
  if (!house) return say(false, LOST);
  if (!row && !crew) return say(false, "Pick who moves in.");
  if (!from) return say(false, "Pick the day they move in.");
  if (to && to < from) return say(false, "They can't move out before they move in.");
  if (typedButBad(f, "charge", charge)) return say(false, "Type what they pay as a number, or leave it empty.");
  const r = await saveRow("crew_stays", row, { ...(row ? {} : { housing_id: house, crew_id: crew }), from_on: from, to_on: to, charge_cents: charge ?? 0 });
  return after(r, "Saved. Nothing is taken out of their pay by itself.", "/crew/housing", "/crew/people/[id]");
}
