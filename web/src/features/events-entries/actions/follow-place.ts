"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, slug, type FormResult } from "../domain/form";

export async function followPlaceAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), kind = f.get("kind"), on = f.get("on") === "1";
  if (!event || (kind !== "place" && kind !== "series")) return say(false, LOST);
  return after(await change("event_follow_set", { p_event: event, p_kind: kind, p_on: on }), on ? "You're following it." : "You stopped following it.", `/events/${slug(f)}`, "/events/alerts");
}
