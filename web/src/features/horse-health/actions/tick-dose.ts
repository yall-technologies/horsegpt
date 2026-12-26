"use server";
import { tickDose } from "@/lib/data/health";
import type { ActionResult } from "../domain/result";
import { showAgain } from "../services/show-again";

const SAID = { skip: "Dose skipped.", reopen: "Dose put back." };

/** Skips a dose, or puts a skipped one back. Giving one is give-dose.ts. */
export async function tickDoseAction(eventId: string, originalAt: string, action: "skip" | "reopen", horseId: string): Promise<ActionResult> {
  const r = await tickDose(eventId, originalAt, action);
  if (!r.ok) return { ok: false, message: r.error };
  await showAgain(horseId);
  return { ok: true, message: SAID[action] };
}
