"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";

const UUID = /^[0-9a-f-]{36}$/i;

/** Records what really happened after a double dose warning. Both dose records stay. */
export async function answerDoubleDoseAction(recordId: string, what: "twice" | "once"): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(recordId) || !["twice", "once"].includes(what)) return { ok: false, message: "That warning is gone." };
  const { sb, userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again to save." };
  const { error } = await sb.rpc("care_record_patch", { p_id: recordId, p_patch: { dose_check: what, dose_check_by: userId, dose_check_at: new Date().toISOString() } });
  if (error) return { ok: false, message: "That didn't save. Someone who can change this horse's care needs to answer." };
  for (const path of ["/health/medicine", "/health", "/care"]) revalidatePath(path, "layout");
  return { ok: true, message: what === "twice" ? "Saved as given twice. Both doses stay on the record." : "Saved as given once. If it came out of stock twice, fix the count in barn stock." };
}
