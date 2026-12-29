"use server";
import { db, savedError } from "@core/data/db";
import type { ActionResult } from "../domain/result";
import { showAgain } from "../services/show-again";

const NOT_REMOVED = "That plan wasn't removed. It may be gone already, or you may not be able to change this horse's records.";
const DOSES_LEFT = "The plan is removed, but its doses are still on the calendar. Delete them there.";

/** Takes a medicine plan and its doses off the calendar. Doses already given stay on the record. */
export async function removePlanAction(planId: string, horseId: string): Promise<ActionResult> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, message: "Sign in first." };
  // Row security removes nothing without an error, so only a row that came back was removed.
  const { data, error } = await sb.from("medication_plans").delete().eq("id", planId).select("calendar_event_id");
  if (error) return { ok: false, message: savedError(error, "removePlan").error };
  const plan = (data as { calendar_event_id: string | null }[] | null)?.[0];
  if (!plan) return { ok: false, message: NOT_REMOVED };
  const left = plan.calendar_event_id ? await sb.from("calendar_events").delete().eq("id", plan.calendar_event_id).select("id") : null;
  if (left?.error) console.error("removePlan calendar", left.error.message);
  await showAgain(horseId);
  if (left && (left.error || !left.data?.length)) return { ok: false, message: DOSES_LEFT };
  return { ok: true, message: "Plan removed, and its doses left the calendar." };
}
