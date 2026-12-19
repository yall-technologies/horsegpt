import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { MESSAGES_PAGE } from "../domain/messages-data-shared";

export type Message = { id: string; from_me: boolean; body: string; sent_at: string; hidden: boolean };

// Oldest first for showing; reads newest-first pages from the database.
export async function listMessages(threadId: string, before?: string | null): Promise<Loaded<Message>> {
  const sb = await supabaseServer();
  type Row = { id: string; mine: boolean; body: string | null; created_at: string; hidden: boolean };
  const r = await loadRows<Row>(sb.rpc("dm_messages", { p_thread: threadId, p_before: before ?? null, p_limit: MESSAGES_PAGE }));
  const rows = r.rows.map((m) => ({ id: m.id, from_me: m.mine, body: m.body ?? "", sent_at: m.created_at, hidden: Boolean(m.hidden) }));
  return { ...r, rows: rows.sort((a, b) => a.sent_at.localeCompare(b.sent_at)) };
}
