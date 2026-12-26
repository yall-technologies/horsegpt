import "server-only";
import type { ChatMessage } from "../domain/types";
import { scrubDm } from "../domain/scrub-dm";
import { rows } from "./rows";
import { signFiles } from "./sign-files";

/** Oldest first, with file links. In a private chat, phone numbers and emails stay covered while Admin's switch says so. */
export async function chatMessages(chat: string, o: { before?: string | null; limit: number; only?: "files" | "pinned"; cover: boolean }) {
  const r = await rows<ChatMessage>("msg_list", { p_chat: chat, p_before: o.before ?? null, p_limit: o.limit, p_only: o.only ?? null });
  const list = await signFiles(r.rows.reverse());
  const cover = (t: string | null | undefined) => (t && o.cover ? scrubDm(t).text : t);
  return { state: r.state, list: o.cover ? list.map((m) => ({ ...m, body: cover(m.body) ?? null, reply: m.reply && { ...m.reply, body: cover(m.reply.body) ?? undefined } })) : list };
}
