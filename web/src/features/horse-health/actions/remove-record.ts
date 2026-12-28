"use server";
import { send } from "../data/call";
import { showAgain } from "../services/show-again";
import type { ActionResult } from "../domain/result";

const REASON_LETTERS = 300;

export async function removeRecordAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const gone = await send<string>("care_record_remove", { p_id: String(f.get("id") ?? ""), p_reason: String(f.get("reason") ?? "").trim().slice(0, REASON_LETTERS) || null });
  if (!gone.ok) return { ok: false, message: gone.error };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: "Taken off. You can put it back any time from Taken-off records." };
}
