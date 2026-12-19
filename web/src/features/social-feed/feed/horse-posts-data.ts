import "server-only";
import { supabaseServer } from "@core/supabase/server";

// SO-13: the horse's owner (or a linked parent) hides one tagged post from the horse page. The post itself stays.
export async function setHorsePostHidden(postId: string, animalId: string, hide: boolean): Promise<{ ok: boolean }> {
  const sb = await supabaseServer();
  const { error } = hide
    ? await sb.from("post_tag_hides").upsert({ post_id: postId, animal_id: animalId }, { ignoreDuplicates: true })
    : await sb.from("post_tag_hides").delete().eq("post_id", postId).eq("animal_id", animalId);
  return { ok: !error };
}
