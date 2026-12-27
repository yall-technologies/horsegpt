"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, num, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { ANIMALS, FIELD, keysOf } from "../config/limits";

/** Animals go onto a field. */
export async function saveGrazing(_: FormResult, f: FormData): Promise<FormResult> {
  const field = id(f, "field_id"), kind = pick(f, "animal_kind", keysOf(ANIMALS)), head = whole(f, "head"), on = day(f, "in_on"), lb = num(f, "average_lb"), grass = num(f, "grass_in");
  if (!field || !kind) return say(false, LOST);
  if (!head) return say(false, "Type how many animals, like 6.");
  if (!on) return say(false, "Pick the day they went in.");
  if (typedButBad(f, "average_lb", lb) || typedButBad(f, "grass_in", grass)) return say(false, "Type the weight and the grass height as numbers.");
  const r = await saveRow("hayfield_grazing", null, { field_id: field, animal_kind: kind, head, in_on: on, average_lb: lb, grass_in: grass, group_name: text(f, "group_name", FIELD.name) || ANIMALS[kind], notes: words(f, "notes", FIELD.note) });
  return after(r, "They're on the field.", "/hay", "/hay/fields/[id]");
}
