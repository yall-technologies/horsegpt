import "server-only";
import { call } from "./call";

// Admins add or rename a pack, turn it on or off, add a sticker (picture already in stickers/<pack>/) or remove one.
// Every change is logged in the database (horsegpt.sticker_pack_save, sticker_item_add, sticker_item_remove).
export function stickerAdmin(tool: "pack" | "add" | "remove", input: { id?: string | null; name?: string; active?: boolean; path?: string; label?: string }) {
  if (tool === "pack") return call<string>("sticker_pack_save", { p_id: input.id ?? null, p_name: input.name ?? null, p_active: input.active ?? null });
  if (tool === "add") return call<string>("sticker_item_add", { p_pack: input.id, p_path: input.path, p_label: input.label ?? "" });
  return call<null>("sticker_item_remove", { p_item: input.id });
}
