"use server";
import { day, id, LOST, say, text, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

const SHIFTS = { up: -1, down: 1, off: 0 } as const;

/** One earlier, one later, or off the day. */
export async function shiftStop(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = id(f, "stop"), by = text(f, "by");
  if (!stop || !Object.hasOwn(SHIFTS, by)) return say(false, LOST);
  return after(await change("store_stop_shift", { p_stop: stop, p_by: SHIFTS[by as keyof typeof SHIFTS] }), by === "off" ? "Taken off the day." : "Moved.");
}
