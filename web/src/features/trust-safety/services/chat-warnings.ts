import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

type Row = { message_id: string | null; why: string[] };
export type ChatWarnings = { person: string[]; byMessage: Map<string, string[]> };

/** What looks like a scam in the messages I got in this chat. When it can't be read, the chat opens without warnings. */
export async function chatWarnings(chat: string): Promise<ChatWarnings> {
  const sb = await supabaseServer();
  const { rows } = await loadRows<Row>(sb.rpc("chat_warnings", { p_chat: chat }));
  return {
    person: rows.flatMap((r) => (r.message_id ? [] : r.why)),
    byMessage: new Map(rows.flatMap((r) => (r.message_id ? [[r.message_id, r.why] as const] : []))),
  };
}
