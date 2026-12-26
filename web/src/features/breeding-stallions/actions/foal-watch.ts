"use server";
import { TEXT } from "../config/limits";
import { id, text, type Result } from "../domain/form";
import { act, refuse } from "../services/act";

const ENDS: Record<string, string> = { foaled: "Alarm over: she foaled. Record the foaling next.", false_alarm: "False alarm. Everyone was told.", still_watching: "Alarm over. The watch goes on." };
const MISSING = "That watch wasn't found.";

export async function addWatcher(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), person = id(f, "person");
  return breeding && person ? act("foal_watch_add", { p_breeding: breeding, p_user: person }, "Added. They were told.") : refuse("Pick a person first.");
}
export async function removeWatcher(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), person = id(f, "person");
  return breeding && person ? act("foal_watch_remove", { p_breeding: breeding, p_user: person }, "Taken off this watch.") : refuse(MISSING);
}
export async function raiseAlarm(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding");
  return breeding ? act("foal_alarm_raise", { p_breeding: breeding, p_note: text(f, "note", TEXT.alarm) }, "Everyone on her watch was told.") : refuse(MISSING);
}
export async function takeAlarm(_: Result, f: FormData): Promise<Result> {
  const alarm = id(f, "alarm");
  return alarm ? act("foal_alarm_take", { p_alarm: alarm }, "You're on it. Everyone was told.") : refuse(MISSING);
}
export async function endAlarm(_: Result, f: FormData): Promise<Result> {
  const alarm = id(f, "alarm"), as = String(f.get("as") ?? "");
  return alarm && ENDS[as] ? act("foal_alarm_end", { p_alarm: alarm, p_as: as }, ENDS[as]) : refuse("Pick how it ended.");
}
/** Makes her alarm device's private address, makes a new one, or turns it on and off. */
export async function setDevice(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), want = String(f.get("want") ?? "");
  if (!breeding || !["new", "on", "off"].includes(want)) return refuse(MISSING);
  return act("foal_device", { p_breeding: breeding, p_new: want === "new", p_on: want === "new" ? null : want === "on" }, want === "new" ? "Here is the new address. Any older one stopped working." : want === "on" ? "Turned on." : "Turned off.");
}
