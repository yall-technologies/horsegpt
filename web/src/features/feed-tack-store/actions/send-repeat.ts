"use server";
import { id, LOST, say, whole, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

const seen = (f: FormData) => whole(f, "seen");
const NO_TOTAL = "The total isn't worked out yet. Try again in a moment.";

/** Sends it now, at the price the member saw. */
export async function sendRepeat(_: FormResult, f: FormData): Promise<FormResult> {
  const repeat = id(f, "repeat"), total = seen(f);
  if (!repeat) return say(false, LOST);
  if (total === null) return say(false, NO_TOTAL);
  return after(await change("store_repeat_send", { p_repeat: repeat, p_seen: total }), "Order sent to your store.");
}
