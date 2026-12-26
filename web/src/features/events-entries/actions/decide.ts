"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, slug, type FormResult } from "../domain/form";

export async function decideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const edit = id(f, "id"), take = f.get("take") === "1";
  return edit ? after(await change("event_edit_decide", { p_edit: edit, p_take: take }), take ? "Changed." : "Turned down.", `/events/${slug(f)}`, "/admin/events") : say(false, LOST);
}
