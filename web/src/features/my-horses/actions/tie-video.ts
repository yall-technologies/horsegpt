"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

/** Says which result a video shows, or that it shows none. */
export async function tieVideo(_: StoryState, form: FormData): Promise<StoryState> {
  const log = String(form.get("video") ?? "");
  const result = String(form.get("result") ?? "");
  if (!ownRef(log) || (result && !ownRef(result))) return { ok: false, message: "That video isn't there any more. Reload the page." };
  const sb = await supabaseServer();
  const { error } = form.get("linked") ? await sb.from("horse_video_links").update({ result_id: result || null }).eq("id", log).select("id").single()
    : await sb.rpc("horse_video_tie", { p_log: log, p_result: result || null });
  if (error) return { ok: false, message: error.message.includes("Only the rider") ? "Only the rider or someone who can edit the horse can change this." : "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: result ? "The video is on that result." : "The video isn't on a result any more." };
}
