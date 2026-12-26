"use server";
import { requireStaff } from "../data/staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, say, type FormResult } from "../domain/form";

const PAGE = "/admin/events";

export async function sameAction(_: FormResult, f: FormData): Promise<FormResult> {
  await requireStaff();
  const keep = id(f, "keep"), drop = id(f, "drop"), same = f.get("same") === "1";
  if (!keep || !drop) return say(false, "Those events weren't found.");
  return after(await change("admin_event_same", { p_keep: keep, p_drop: drop, p_same: same }), same ? "Put together. Old links open the one you kept." : "Kept apart. They won't come up again.", PAGE, "/events");
}
