import "server-only";
import type { VideoRef } from "@/lib/learn-core";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

type Linked = { day: string; what: string; result: string | null; link: VideoRef };

/** Keeps a YouTube or Vimeo link on the horse. The video itself stays where it is. */
export async function saveVideoLink(animal: string, v: Linked): Promise<StoryState> {
  const { error } = await (await supabaseServer()).from("horse_video_links")
    .insert({ animal_id: animal, provider: v.link.provider, video_key: v.link.key, what: v.what, filmed_on: v.day, result_id: v.result });
  if (!error) return { ok: true, message: "Video added." };
  if (error.code === "23505") return { ok: false, message: "That video is already on this horse." };
  return { ok: false, message: error.message.includes("HG_OTHER_HORSE") ? "That result belongs to another horse. Pick a different one." : "The video didn't save. Check your signal and try again." };
}
