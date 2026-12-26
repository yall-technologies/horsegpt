"use server";
import { deletePlan } from "@/lib/data/health";
import type { ActionResult } from "../domain/result";
import { showAgain } from "../services/show-again";

/** Takes a medicine plan and its doses off the calendar. Doses already given stay on the record. */
export async function removePlanAction(planId: string, horseId: string): Promise<ActionResult> {
  const r = await deletePlan(planId);
  if (!r.ok) return { ok: false, message: r.error };
  await showAgain(horseId);
  return { ok: true, message: "Plan removed, and its doses left the calendar." };
}
