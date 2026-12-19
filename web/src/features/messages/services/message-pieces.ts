import "server-only";
import { isAttachment, type Attachment } from "../domain/attachment";
import { call } from "./call";

// One message's photos, videos and files, if I can read it (horsegpt.dm_message_pieces).
export type MessagePieces = { threadId: string; mine: boolean; pieces: Attachment[] };

export async function messagePieces(id: string): Promise<MessagePieces | null> {
  const r = await call<{ thread_id: string; mine: boolean; pieces: unknown }[]>("dm_message_pieces", { p_message: id });
  const row = r.ok ? r.data[0] : undefined;
  if (!row) return null;
  return { threadId: row.thread_id, mine: row.mine, pieces: Array.isArray(row.pieces) ? row.pieces.filter(isAttachment) : [] };
}
