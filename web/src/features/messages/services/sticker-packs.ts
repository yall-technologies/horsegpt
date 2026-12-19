import "server-only";
import { call } from "./call";
import { attachmentLinks } from "./attachment-links";

// Sticker packs with short-lived picture links (horsegpt.sticker_packs_list): members get active packs, admins all.
export type Sticker = { id: string; path: string; label: string; url: string | null };
export type StickerPack = { id: string; name: string; active: boolean; items: Sticker[] };

export async function stickerPacks(): Promise<StickerPack[]> {
  const r = await call<{ id: string; name: string; active: boolean; items: { id: string; path: string; label: string }[] }[]>("sticker_packs_list", {});
  if (!r.ok) return [];
  const links = await attachmentLinks(r.data.flatMap((p) => p.items.map((i) => i.path)), "stickers");
  return r.data.map((p) => ({ id: p.id, name: p.name, active: p.active, items: p.items.map((i) => ({ ...i, url: links.get(i.path) ?? null })) }));
}
