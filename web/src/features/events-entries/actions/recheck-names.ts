"use server";
import { requireStaff } from "../data/staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { type FormResult } from "../domain/form";

const PAGE = "/admin/events";

export async function recheckNamesAction(): Promise<FormResult> {
  await requireStaff();
  const r = await change<number>("event_names_recheck", {});
  return after(r, r.ok ? `Checked every name against the word list. ${r.id} changed.` : "", PAGE, "/events");
}
