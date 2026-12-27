"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, num, say, typedButBad, type FormResult } from "@core/forms/read";

/** Animals come off, and the field starts its rest. */
export async function endGrazing(_: FormResult, f: FormData): Promise<FormResult> {
  const turn = id(f, "id"), on = day(f, "out_on"), started = day(f, "in_on"), grass = num(f, "grass_out");
  if (!turn) return say(false, LOST);
  if (!on || (started && on < started)) return say(false, "Pick the day they came off. It can't be before they went in.");
  if (typedButBad(f, "grass_out", grass)) return say(false, "Type the grass height as a number of inches.");
  return after(await saveRow("hayfield_grazing", turn, { out_on: on, grass_out: grass }), "They're off, and the field is resting.", "/hay", "/hay/fields/[id]");
}
