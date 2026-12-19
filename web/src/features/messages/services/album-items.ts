import "server-only";
import { isAttachment, type Attachment } from "../domain/attachment";
import { call } from "./call";

// The photos and videos in one album, in the order they were added (horsegpt.dm_album_items_list).
export type AlbumItem = { messageId: string; path: string; piece: Attachment | null; mine: boolean };

export async function albumItems(album: string): Promise<AlbumItem[] | null> {
  const r = await call<{ message_id: string; path: string; piece: unknown; mine: boolean }[]>("dm_album_items_list", { p_album: album });
  if (!r.ok) return null;
  return r.data.map((i) => ({ messageId: i.message_id, path: i.path, piece: isAttachment(i.piece) ? i.piece : null, mine: i.mine }));
}
