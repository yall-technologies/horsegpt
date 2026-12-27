"use server";
import { keepFile } from "@core/data/keep-file";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, pick, say, text, words, type FormResult } from "@core/forms/read";
import { cornersFrom } from "@core/map/shape";
import { FIELD, keysOf, PHOTO_CORNERS, PHOTO_KIND } from "../config/limits";

/** Adds a photo or a paper to a piece of land. With four corners tapped it is laid on the map. */
export async function savePhoto(_: FormResult, f: FormData): Promise<FormResult> {
  const parcel = id(f, "parcel_id"), kind = pick(f, "kind", keysOf(PHOTO_KIND)), corners = cornersFrom(text(f, "corners", FIELD.map)), file = f.get("file");
  if (!parcel || !kind) return say(false, LOST);
  if (!(file instanceof File) || !file.size) return say(false, "Pick a photo or a paper first.");
  if (corners.length && (corners.length !== PHOTO_CORNERS || !file.type.startsWith("image/"))) return say(false, "To lay a photo on the map, tap exactly four corners: top left, top right, bottom right, bottom left.");
  const kept = await keepFile(file, "land");
  if (!kept.path) return say(false, kept.error ?? LOST);
  const r = await saveRow("acrebook_photos", null, { parcel_id: parcel, kind, caption: words(f, "caption", FIELD.caption), taken_on: day(f, "taken_on"), file_path: kept.path, corners: corners.length ? corners : null });
  return after(r, "It's saved with this land.", "/acres/[id]");
}
