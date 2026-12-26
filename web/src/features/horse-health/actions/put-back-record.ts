"use server";
import { send } from "../data/call";
import { showAgain } from "../services/show-again";
import type { ActionResult } from "../domain/result";

export async function putBackRecordAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const back = await send<string>("care_record_put_back", { p_history: String(f.get("id") ?? "") });
  if (!back.ok) return { ok: false, message: back.error };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: "It's back on the horse's record." };
}
