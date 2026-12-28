"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, isUuid, LOST, say, slug, type FormResult } from "../domain/form";

export async function inviteAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), to = f.getAll("to").filter(isUuid);
  if (!event) return say(false, LOST);
  if (!to.length) return say(false, "Pick who to invite.");
  const r = await change<number>("event_invite", { p_event: event, p_to: to });
  return after(r, r.ok && r.id ? `Invited ${r.id}.` : "They already have an invite.", `/events/${slug(f)}`);
}
