"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { FAILED, NOT_YOURS, type PhotoDone } from "../domain/photo-words";
import { editable } from "../services/editable";
import { makeMain } from "../services/make-main";

export async function mainHorsePhoto(animalId: string, photoId: string): Promise<PhotoDone> {
  const me = await getMe();
  const sb = me ? await editable(animalId) : null;
  if (!me || !sb) return NOT_YOURS;
  const { data } = await sb.from("animal_photos").select("id,path").eq("id", photoId).eq("animal_id", animalId).maybeSingle();
  if (!data || !(await makeMain(sb, animalId, data as { id: string; path: string }, me.userId))) return FAILED;
  revalidatePath("/horses", "layout");
  return { ok: true };
}
