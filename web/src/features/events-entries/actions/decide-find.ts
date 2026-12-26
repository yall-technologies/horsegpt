"use server";
import { isYmd } from "@/lib/care-dates";
import { requireStaff } from "../data/staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, MIN_NAME, say, text, TEXT, type FormResult } from "../domain/form";

export async function decideFindAction(_: FormResult, f: FormData): Promise<FormResult> {
  await requireStaff();
  const find = id(f, "id"), yes = f.get("yes") === "1", name = text(f, "name", TEXT.place), starts = text(f, "starts_on");
  if (!find) return say(false, LOST);
  if (yes && (name.length < MIN_NAME || !isYmd(starts))) return say(false, "Add the name and the first day.");
  return after(await change("admin_event_find_decide", { p_id: find, p_yes: yes, p_name: yes ? name : null, p_starts: yes ? starts : null }), yes ? "Added to events." : "Left out.", "/admin/events", "/events");
}
