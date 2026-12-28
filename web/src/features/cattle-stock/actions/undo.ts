"use server";
import { change } from "../data/call";
import { isUuid, say, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Takes back one tap: everything it saved, for every animal in it. */
export async function undoAction(taps: string): Promise<FormResult> {
  const list = taps.split(",").filter(isUuid);
  if (!list.length) return say(false, "There is nothing to take back.");
  let n = 0;
  for (const tap of list) {
    const r = await change<number>("stock_undo", { p_ref: tap });
    if (!r.ok) return after(r, "");
    n += r.id;
  }
  return after({ ok: true, id: n }, n ? "Taken back." : "There was nothing left to take back.");
}
