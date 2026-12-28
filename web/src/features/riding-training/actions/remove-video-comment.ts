"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { str, uuidOrNull } from "../data/action-shared";

/** Removes a comment: my own, or any on my own ride. The database holds that rule. */
export async function removeVideoComment(form: FormData) {
  const id = uuidOrNull(str(form, "comment"));
  const log = uuidOrNull(str(form, "log"));
  if (!id || !log) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("video_comments").delete().eq("id", id);
  if (error) console.error("[riding] remove video comment:", error.message);
  revalidatePath(`/coaching/${log}`);
  revalidatePath("/coaching");
}
