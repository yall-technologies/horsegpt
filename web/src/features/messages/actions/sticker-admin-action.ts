"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { stickerAdmin } from "../services/sticker-admin";

// Admins: add a pack, turn one on or off, or remove a sticker. The database refuses anyone else and logs each change.
export async function stickerAdminAction(form: FormData) {
  const tool = form.get("tool");
  const id = String(form.get("id") ?? "");
  if (tool === "pack") await stickerAdmin("pack", { id: isUuid(id) ? id : null, name: String(form.get("name") ?? "").trim() || undefined, active: form.has("active") ? form.get("active") === "1" : undefined });
  if (tool === "remove" && isUuid(id)) await stickerAdmin("remove", { id });
  revalidatePath("/messages/stickers");
}
