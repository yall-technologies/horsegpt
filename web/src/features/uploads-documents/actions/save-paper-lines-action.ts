"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isId } from "../domain/is-id";
import type { LineAnswer } from "../domain/paper-lines";
import { filePaper, type Filed } from "../services/file-paper";

export type LinesSaved = { ok: boolean; saved: number; filed?: Filed };
const TOUCHED = ["/uploads", "/health/coggins", "/health/shots", "/reminders", "/calendar", "/today", "/money"];

/** Saves the checked lines of one file, to one of the member's horses unless the paper is about the member. The database saves all of them or none. */
export async function savePaperLinesAction(uploadId: string, horseId: string | null, answers: LineAnswer[]): Promise<LinesSaved> {
  if (!isId(uploadId) || (horseId !== null && !isId(horseId))) return { ok: false, saved: 0 };
  const sb = await supabaseServer();
  const { data, error } = horseId
    ? await sb.rpc("upload_lines_save", { p_upload: uploadId, p_animal: horseId, p_answers: answers })
    : await sb.rpc("upload_lines_save_own", { p_upload: uploadId, p_answers: answers });
  if (error) { console.error("[uploads] saving lines:", error.message); return { ok: false, saved: 0 }; }
  const filed = await filePaper(uploadId);
  for (const p of TOUCHED) revalidatePath(p);
  if (horseId) revalidatePath(`/horses/a-${horseId}`);
  return { ok: true, saved: Number(data) || 0, filed };
}
