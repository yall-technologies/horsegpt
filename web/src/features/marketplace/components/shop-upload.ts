"use client";
import { withoutLocation } from "@core/photos/strip-location";
import { supabaseBrowser } from "@core/supabase/client";
import { shrink } from "@/components/market/ad-form-core";
import { PHOTO_BYTES, safeFileName } from "@/lib/market/core";

/** Sends one picked photo to the member's own folder, the same way the ad form does. Gives back its path, or null. */
export async function uploadShopPhoto(userId: string, file: File, at: number): Promise<string | null> {
  if (!file.type.startsWith("image/") || file.size > PHOTO_BYTES) return null;
  try {
    const small = await shrink(file);
    const path = `${userId}/shop/${Date.now()}-${at}-${safeFileName(small.name)}`;
    const { error } = await supabaseBrowser().storage.from("listings").upload(path, await withoutLocation(small), { contentType: small.type || "image/jpeg", upsert: true });
    return error ? null : path;
  } catch {
    return null;
  }
}
