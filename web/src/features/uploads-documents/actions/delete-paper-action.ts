"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isId } from "../domain/is-id";
import { BUCKET } from "../domain/uploads-data-shared";
import type { PaperResult } from "./paper-actions";

/** Deletes a file in the trash for good, the stored original too. Only from the trash, and only the member's own. */
export async function deletePaperAction(id: string): Promise<PaperResult> {
  if (!isId(id)) return { ok: false, why: "gone" };
  const sb = await supabaseServer();
  const me = (await sb.auth.getUser()).data.user?.id;
  if (!me) return { ok: false, why: "gone" };
  const { data, error } = await sb.from("uploads").delete().eq("id", id).eq("owner_id", me).eq("status", "undone").select("file_path");
  if (error) { console.error("[uploads] delete for good:", error.message); return { ok: false, why: "failed" }; }
  const path = (data as { file_path: string }[])[0]?.file_path;
  if (!path) return { ok: false, why: "gone" };
  const gone = await sb.storage.from(BUCKET).remove([path]);
  if (gone.error) console.error("[uploads] stored original not removed:", gone.error.message);
  revalidatePath("/uploads", "layout");
  return { ok: true };
}
