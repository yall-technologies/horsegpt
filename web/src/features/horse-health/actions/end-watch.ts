"use server";
import { send } from "../data/call";
import type { ActionResult } from "../domain/result";
import { showAgain } from "../services/show-again";

/** Stops watching a horse. The checks that are left come off the calendar; the temperatures stay on the record. */
export async function endWatchAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const sent = await send("health_watch_end", { p_id: String(f.get("id") ?? "") });
  if (!sent.ok) return { ok: false, message: sent.error };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: "Stopped. The temperatures stay on the record." };
}
