"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** Hands an alert to someone on the farm, who gets a notice. */
export async function giveAlert(_: FormResult, f: FormData): Promise<FormResult> {
  const alert = id(f, "id"), to = id(f, "to");
  if (!alert) return say(false, LOST);
  if (!to) return say(false, "Pick who should look at it.");
  return after(await runDoor("ranch_alert_give", { p_alert: alert, p_to: to }), "It's theirs now. They get a notice.", "/ranch/watch", "/ranch/watch/[id]");
}
