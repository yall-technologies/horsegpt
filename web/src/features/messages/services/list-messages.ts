import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { isAttachment, type Attachment } from "../domain/attachment";
import { toReactions, type Reaction } from "../domain/reaction";
import { readCallLine, type CallLine } from "../domain/call";
import { readAuto, type AutoKind } from "../domain/auto-reply";

export type Message = {
  id: string; from_me: boolean; sender_name: string; body: string; sent_at: string; hidden: boolean;
  attachments: Attachment[]; transcript: string | null; edited: boolean; reactions: Reaction[]; pinned: boolean; saved: boolean;
  reply: { id: string; name: string; body: string } | null; threadReplies: number; rich: boolean; call: CallLine | null; auto: AutoKind | null;
};

type Row = {
  id: string; mine: boolean; sender_name: string | null; body: string | null; created_at: string; hidden: boolean;
  attachments: unknown; transcript: string | null; edited: boolean; reactions: unknown; pinned: boolean; saved: boolean;
  reply_to: string | null; reply_name: string | null; reply_body: string | null; thread_replies: number | null; format: string | null; card: unknown;
};

// Oldest first for showing; reads newest-first pages (horsegpt.dm_thread_messages: any kind, with names, edits,
// replies, reactions, pins, my saved marks and side-thread counts). With root: that message's side thread. With topic:
// that topic's posts (horsegpt.dm_topic_messages); otherwise the General stream leaves topic posts out.
export async function listMessages(threadId: string, before: string | null, page: number, root: string | null = null,
  topic: string | null = null): Promise<Loaded<Message>> {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(topic
    ? sb.rpc("dm_topic_messages", { p_topic: topic, p_before: before ?? null, p_limit: page })
    : sb.rpc("dm_thread_messages", { p_thread: threadId, p_before: before ?? null, p_limit: page, p_root: root }));
  const rows = r.rows.map((m): Message => ({
    id: m.id, from_me: m.mine, sender_name: m.sender_name ?? "Member", body: m.body ?? "", sent_at: m.created_at, hidden: Boolean(m.hidden),
    attachments: Array.isArray(m.attachments) ? m.attachments.filter(isAttachment) : [], transcript: m.transcript ?? null,
    edited: Boolean(m.edited), reactions: toReactions(m.reactions), pinned: Boolean(m.pinned), saved: Boolean(m.saved),
    reply: m.reply_to ? { id: m.reply_to, name: m.reply_name ?? "", body: m.reply_body ?? "" } : null,
    threadReplies: m.thread_replies ?? 0, rich: m.format === "rich", call: readCallLine(m.card), auto: readAuto(m.card),
  }));
  return { ...r, rows: rows.sort((a, b) => a.sent_at.localeCompare(b.sent_at)) };
}
