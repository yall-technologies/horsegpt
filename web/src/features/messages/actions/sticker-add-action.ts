"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { stickerAdmin } from "../services/sticker-admin";

// Admins: after the picture is uploaded to stickers/<pack>/, add it to the pack with its name.
export async function stickerAddAction(input: { pack: string; path: string; label: string }): Promise<{ error?: string }> {
  if (!isUuid(input.pack) || typeof input.path !== "string" || typeof input.label !== "string") return { error: "Reload the page and try again." };
  const r = await stickerAdmin("add", { id: input.pack, path: input.path, label: input.label.trim() });
  if (!r.ok) return { error: r.error };
  revalidatePath("/messages/stickers");
  return {};
}
