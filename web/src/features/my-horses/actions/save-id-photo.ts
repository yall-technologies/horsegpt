"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { cleanMarks, isSide, type Mark } from "../domain/id-photo";
import type { StoryState } from "../domain/milestone";
import { editable } from "../services/editable";

/** Puts a gallery photo, with its marks, on one side of the horse's ID. photoId null takes that side off. */
export async function saveIdPhoto(animal: string, side: string, photoId: string | null, marks: Mark[]): Promise<NonNullable<StoryState>> {
  if (!isSide(side) || (photoId !== null && !ownRef(photoId))) return { ok: false, message: "Pick a photo first." };
  const sb = await editable(animal);
  if (!sb) return { ok: false, message: "Only owners and people with Can edit can change this." };
  const table = sb.from("horse_id_photos");
  const { error } = photoId ? await table.upsert({ animal_id: animal, side, photo_id: photoId, marks: cleanMarks(marks) }, { onConflict: "animal_id,side" })
    : await table.delete().eq("animal_id", animal).eq("side", side);
  if (error?.message.includes("HG_LIMIT")) return { ok: false, message: "That's more marks than one photo can have. Remove one first." };
  if (error) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: photoId ? "ID photo saved." : "ID photo taken off." };
}
