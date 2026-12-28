"use server";
import { scrubDm } from "../domain/scrub-dm";
import { chatHead } from "../services/chat-head";
import { rows } from "../services/rows";

/** Earlier words are covered the same way as the chat they came from. */
export async function oldWords(chat: string, id: string) {
  const [{ head }, r] = await Promise.all([chatHead(chat), rows<{ body: string; replaced_at: string }>("msg_history", { p_id: id })]);
  return head?.covers_contacts === false ? r.rows : r.rows.map((o) => ({ ...o, body: scrubDm(o.body).text }));
}
