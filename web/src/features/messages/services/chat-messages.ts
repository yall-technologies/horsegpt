import "server-only";
import { chatWarnings, myMutes } from "@features/trust-safety/server";
import { coverMessage } from "../domain/cover-message";
import type { ChatMessage } from "../domain/types";
import { scrubDm } from "../domain/scrub-dm";
import { rows } from "./rows";
import { signFiles } from "./sign-files";

/** Oldest first, with file links, and marked for the reader: people they muted, and words that look like a scam. In a private chat, phone numbers and emails stay covered while Admin's switch says so, and always with someone under 18. */
export async function chatMessages(chat: string, o: { before?: string | null; limit: number; only?: "files" | "pinned"; cover: boolean }) {
  const listed = await rows<ChatMessage>("msg_list", { p_chat: chat, p_before: o.before ?? null, p_limit: o.limit, p_only: o.only ?? null });
  const r = listed.state === "missing" ? await rows<ChatMessage>("group_chat_messages", { p_group: chat, p_before: o.before ?? null, p_limit: o.limit }) : listed;
  const [signed, isMuted, warn] = await Promise.all([signFiles(r.rows.reverse()), myMutes(), chatWarnings(chat)]);
  const list = signed.map((m) => (m.mine ? m : { ...m, muted: isMuted("member", m.sender), warn: warn.byMessage.get(m.id) }));
  return { state: r.state, list: o.cover ? list.map((m) => coverMessage(m, (t) => scrubDm(t).text)) : list };
}
