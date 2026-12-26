"use server";
import { db } from "@core/data/db";
import { isState } from "@core/config/states";
import { isYmd } from "@/lib/care-dates";
import { createHaulPost } from "@/lib/data/travel";
import { after } from "../services/after";
import { id, say, slug, text, TEXT, type FormResult } from "../domain/form";

const SPACES_MAX = 20;

/** A ride to this event goes on the same hauling board as every other post, with the event tied to it. */
export async function rideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), s = slug(f), from = text(f, "from_state").toUpperCase(), leave = text(f, "leave_on"), spaces = Number(text(f, "spaces"));
  if (!event || !s) return say(false, "That event wasn't found.");
  if (!isState(from)) return say(false, "Pick the state you leave from.");
  if (!isYmd(leave)) return say(false, "Add the day you leave.");
  const { sb } = await db();
  const { data: e } = await sb.from("events").select("name,city,state").eq("id", event).maybeSingle();
  const to = e as { name: string; city: string | null; state: string | null } | null;
  if (!to?.state) return say(false, "This event has no state posted yet, so a ride can't be tied to it.");
  const r = await createHaulPost({
    kind: f.get("kind") === "need_ride" ? "need_ride" : "have_room", fromCity: text(f, "from_city", TEXT.short) || null, fromState: from, toCity: to.city, toState: to.state,
    leaveOn: leave, spaces: Number.isInteger(spaces) && spaces > 0 ? Math.min(spaces, SPACES_MAX) : null, notes: [`Going to ${to.name}.`, text(f, "notes", TEXT.long)].filter(Boolean).join(" "),
  });
  if (r.ok) await sb.from("haul_posts").update({ event_id: event }).eq("id", r.id);
  return after(r, "Posted here and on the hauling board.", `/events/${s}`, "/travel/haul");
}
