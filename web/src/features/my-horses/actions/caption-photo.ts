"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import { FAILED, type PhotoDone } from "../domain/photo-words";

export async function captionHorsePhoto(photoId: string, caption: string): Promise<PhotoDone> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("animal_photos").update({ caption: caption.trim().slice(0, TEXT.caption) || null }).eq("id", photoId).select("id");
  if (error || !data?.length) return FAILED;
  revalidatePath("/horses", "layout");
  return { ok: true };
}
