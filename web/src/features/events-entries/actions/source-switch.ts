"use server";
import { requireStaff } from "../data/staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { text, type FormResult } from "../domain/form";

const PAGE = "/admin/events";

export async function sourceSwitchAction(_: FormResult, f: FormData): Promise<FormResult> {
  await requireStaff();
  const on = f.get("on") === "1";
  return after(await change("admin_event_source_set", { p_key: text(f, "key"), p_on: on }), on ? "This source is on." : "This source is off, and its events are hidden.", PAGE, "/events");
}
