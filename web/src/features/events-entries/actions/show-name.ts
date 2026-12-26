"use server";
import { db } from "@core/data/db";
import { after } from "../services/after";
import { id, say, slug, type FormResult } from "../domain/form";

export async function showNameAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), on = f.get("on") === "1";
  const { sb, userId } = await db();
  if (!event || !userId) return say(false, "That event wasn't found.");
  const { data, error } = await sb.from("event_rsvps").update({ show_name: on }).eq("event_id", event).eq("user_id", userId).select("event_id");
  if (error || !data?.length) return say(false, "Say you're going first, then pick this.");
  return after({ ok: true, id: event }, on ? "People who follow you can see you're going." : "Your name is off the list. You still count as one person.", `/events/${slug(f)}`);
}
