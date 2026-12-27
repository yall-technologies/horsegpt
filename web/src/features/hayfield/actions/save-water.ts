"use server";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, num, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, WATER_KIND } from "../config/limits";

/** Adds a well, ditch, pond or pivot, or changes one. With a turn it shows in Today. */
export async function saveWater(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "name", FIELD.name), kind = pick(f, "kind", keysOf(WATER_KIND)), every = whole(f, "turn_every_days"), hours = num(f, "turn_hours");
  if (!name) return say(false, "Name the water, like East ditch.");
  if (!kind) return say(false, LOST);
  if (typedButBad(f, "turn_every_days", every) || every === 0 || typedButBad(f, "turn_hours", hours)) return say(false, "Type the days between turns and the hours as numbers above zero.");
  const r = await saveRow("hayfield_waters", id(f, "id"), {
    name, kind, turn_every_days: every, turn_hours: hours, next_turn_on: day(f, "next_turn_on"), field_id: id(f, "field_id"), farm_id: id(f, "farm_id"),
    right_number: words(f, "right_number", FIELD.short), reading_unit: words(f, "reading_unit", FIELD.unit), notes: words(f, "notes", FIELD.note), tz: await getTz(),
  });
  return after(r, "The water is saved.", "/hay", "/hay/water");
}
