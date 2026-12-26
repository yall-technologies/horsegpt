"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { FAILED, type PhotoDone } from "../domain/photo-words";

/** Takes a photo off the horse. The file goes too when the member who removes it is the one who added it. */
export async function removeHorsePhoto(photoId: string): Promise<PhotoDone> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("animal_photos").delete().eq("id", photoId).select("animal_id,path");
  const gone = (data as { animal_id: string; path: string }[] | null)?.[0];
  if (error) return FAILED;
  if (!gone) return { ok: false, error: "Only an owner, or the person who added this photo, can remove it." };
  await sb.from("animals").update({ photo_path: null }).eq("id", gone.animal_id).eq("photo_path", gone.path);
  if (gone.path.startsWith(`${me.userId}/`)) await sb.storage.from("photos").remove([gone.path]);
  revalidatePath("/horses", "layout");
  return { ok: true };
}
