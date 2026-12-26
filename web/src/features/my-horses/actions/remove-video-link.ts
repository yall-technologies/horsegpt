"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

/** Takes a linked video off the horse. It stays on the site it came from. */
export async function removeVideoLink(_: StoryState, form: FormData): Promise<StoryState> {
  const id = String(form.get("video") ?? "");
  if (!ownRef(id)) return { ok: false, message: "That video isn't there any more. Reload the page." };
  const { data, error } = await (await supabaseServer()).from("horse_video_links").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, message: "It wasn't removed. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Video removed." };
}
