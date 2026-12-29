"use server";
import { db } from "@core/data/db";
import { after } from "../services/after";
import { id, say, slug, type FormResult } from "../domain/form";

export async function showNameAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), on = f.get("on") === "1";
  const { sb, userId } = await db();
  if (!event || !userId) return say(false, "That event wasn't found.");
  const { data, error } = await sb.from("event_rsvps").update({ show_name: on }).eq("event_id", event).eq("user_id", userId).select("event_id");
  const missing = !error && !data.length && (await sb.from("event_rsvps").insert({ event_id: event, status: "going", show_name: on })).error;
  if (error || missing) return say(false, "That didn't save. Try again.");
  return after({ ok: true, id: event }, on ? "People who follow you can see you're going." : "Your name is off the list. You still count as one person.", `/events/${slug(f)}`);
}
