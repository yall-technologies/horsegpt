"use server";
import { setSaved } from "@/lib/data/events-extra";
import { after } from "../services/after";
import { id, say, slug, type FormResult } from "../domain/form";

export async function saveEventAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event");
  if (!event) return say(false, "That event wasn't found.");
  const on = f.get("on") === "1";
  const s = slug(f);
  return after(await setSaved(event, on), on ? "Saved." : "Taken off your list.", "/events", "/events/mine", ...(s ? [`/events/${s}`] : []));
}
