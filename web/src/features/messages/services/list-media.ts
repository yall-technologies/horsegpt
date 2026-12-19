import "server-only";
import { isAttachment, type Attachment } from "../domain/attachment";
import type { MediaTab } from "../domain/media";
import { call } from "./call";

// A chat's media tab: photos and videos, files, voice or links, newest first; words search photo descriptions, file
// names and message text (horsegpt.dm_media; page size from the admin panel).
export type MediaRow = { messageId: string; at: string; mine: boolean; sender: string; piece: Attachment | null; url: string | null };

export async function listMedia(thread: string, tab: MediaTab, q: string | null, before: string | null): Promise<MediaRow[] | null> {
  const r = await call<{ message_id: string; created_at: string; mine: boolean; sender_name: string; piece: Record<string, unknown> }[]>(
    "dm_media", { p_thread: thread, p_kind: tab, p_q: q, p_before: before });
  if (!r.ok) return null;
  return r.data.map((m) => ({
    messageId: m.message_id, at: m.created_at, mine: m.mine, sender: m.sender_name,
    piece: isAttachment(m.piece) ? m.piece : null, url: typeof m.piece.url === "string" ? m.piece.url : null,
  }));
}
