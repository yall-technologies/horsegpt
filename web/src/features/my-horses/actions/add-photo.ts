"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { PHOTO } from "../config/limits";
import { FAILED, NOT_YOURS, type PhotoDone } from "../domain/photo-words";
import { makeMain } from "../services/make-main";

/** Keeps a photo the browser already put in the member's own folder. main: it also becomes the photo shown on the horse. */
export async function addHorsePhoto(animalId: string, path: string, main: boolean): Promise<PhotoDone> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again." };
  if (!path.startsWith(`${me.userId}/horses/`) || path.length > PHOTO.pathChars || path.includes("..")) return { ok: false, error: "That photo didn't upload. Try again." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("animal_photos").insert({ animal_id: animalId, path }).select("id").single();
  if (error || !data) return error?.code === "42501" ? NOT_YOURS : FAILED;
  if (main && !(await makeMain(sb, animalId, { id: (data as { id: string }).id, path }, me.userId))) return { ok: false, error: "The photo is in the gallery, but it didn't become the main photo. Try Make main." };
  revalidatePath("/horses", "layout");
  return { ok: true };
}
