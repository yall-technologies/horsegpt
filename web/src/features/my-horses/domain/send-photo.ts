import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { PHOTO } from "../config/limits";

export type Sent = { ok: true; path: string; file: File } | { ok: false; error: string };

const isPhoto = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

// Phone photos are big: shrink to a JPEG before sending (the photos bucket takes 5 MB a file).
async function shrink(f: File): Promise<File> {
  try {
    const picture = await createImageBitmap(f);
    const k = Math.min(1, PHOTO.widest / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * k);
    canvas.height = Math.round(picture.height * k);
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", PHOTO.quality));
    return blob ? new File([blob], "horse.jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

/** From the phone straight to the member's own private folder, with the place it was taken removed. */
export async function sendPhoto(animalId: string, picked: File): Promise<Sent> {
  if (!isPhoto(picked)) return { ok: false, error: `${picked.name} isn't a photo. Pick a JPG, PNG or HEIC.` };
  const file = await shrink(picked);
  if (file.size > PHOTO.bytes) return { ok: false, error: `${picked.name} is over 5 MB. Pick a smaller one.` };
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { ok: false, error: "Sign in again, then try once more." };
  const path = `${data.user.id}/horses/${animalId}-${crypto.randomUUID().slice(0, PHOTO.idChars)}.jpg`;
  const { error } = await sb.storage.from("photos").upload(path, await withoutLocation(file), { contentType: file.type || "image/jpeg", upsert: false });
  return error ? { ok: false, error: `${picked.name} didn't upload. Check your signal and try again.` } : { ok: true, path, file };
}
