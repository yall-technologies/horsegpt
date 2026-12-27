"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, maybe, say, signed, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, STATE, type StateKey } from "../config/limits";

/** Writes down what a tank, fence or gate reads right now. The database opens or closes its alerts. */
export async function addReading(_: FormResult, f: FormData): Promise<FormResult> {
  const device = id(f, "device_id"), value = signed(f, "value"), state = maybe(f, "state", Object.keys(STATE) as StateKey[]);
  if (!device) return say(false, LOST);
  if (typedButBad(f, "value", value)) return say(false, "Type the reading as a number.");
  if (value === null && state === null) return say(false, "Type or pick what it reads.");
  const r = await saveRow("ranchwatch_readings", null, { device_id: device, value, state, note: words(f, "note", FIELD.reading) });
  return after(r, "The reading is saved.", "/ranch/watch", "/ranch/watch/[id]");
}
