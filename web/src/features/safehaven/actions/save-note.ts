"use server";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, pick, say, text, typedButBad, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, NOTE } from "../config/limits";

export async function saveNote(_: FormResult, f: FormData): Promise<FormResult> {
  const horse = id(f, "case_id"), kind = pick(f, "kind", keysOf(NOTE)), on = day(f, "on_date"), body = text(f, "body", FIELD.note), cost = cents(f, "cost");
  if (!horse || !kind) return say(false, LOST);
  if (!body) return say(false, "Write what was done.");
  if (!on) return say(false, "Pick a real day.");
  if (typedButBad(f, "cost", cost)) return say(false, "Type the money as a number.");
  return after(await saveRow("safehaven_notes", null, { case_id: horse, kind, on_date: on, body, cost_cents: cost }), "Written down.", "/rescue/office/[id]");
}
