"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { editableAnimal } from "../services/editable-animal";
import { STORAGE_PATH_TEXT } from "../domain/text-limits";

// The photo is already in the member's own folder of the "photos" bucket (sent straight from the phone).
export async function setHorsePhoto(animalId: string, path: string): Promise<{ error?: string }> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (!path.startsWith(`${me.userId}/horses/`) || path.length > STORAGE_PATH_TEXT) return { error: "That photo didn't upload. Try again." };
  const sb = await editableAnimal(animalId);
  if (!sb) return { error: "Only this horse's owners and people with Can edit can change its photo." };
  const { error } = await sb.from("animals").update({ photo_path: path }).eq("id", animalId);
  if (error) return { error: "The photo uploaded but didn't save to the horse. Try again." };
  revalidatePath("/horses", "layout");
  return {};
}
