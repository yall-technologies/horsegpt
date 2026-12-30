"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { LineAnswer } from "../domain/paper-lines";
import { saveCogginsCare, type CogginsCare } from "../services/save-coggins-care";

const UUID = /^[0-9a-f-]{36}$/i;

/** Saves the checked lines of one file to one of the member's horses. The database saves all of them or none. */
export async function savePaperLinesAction(uploadId: string, horseId: string, answers: LineAnswer[]): Promise<{ ok: boolean; saved: number }> {
  if (!UUID.test(uploadId) || !UUID.test(horseId)) return { ok: false, saved: 0 };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("upload_lines_save", { p_upload: uploadId, p_animal: horseId, p_answers: answers });
  if (error) { console.error("[uploads] upload_lines_save:", error.message); return { ok: false, saved: 0 }; }
  const care = await saveCogginsCare(uploadId, horseId).catch((e: Error): CogginsCare => { console.error("[uploads] Coggins record:", e.message); return "missing"; });
  revalidatePath("/uploads");
  if (care === "made") for (const path of ["/health/shots", "/health/coggins", "/reminders", "/calendar", "/today"]) revalidatePath(path);
  revalidatePath(`/horses/a-${horseId}`);
  return { ok: true, saved: Number(data) || 0 };
}
