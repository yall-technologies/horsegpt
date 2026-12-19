import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Direct messages between members (kept apart from AI chat), on the live backend: tables in the private lockbox,
// reached only through these functions (security definer; each checks the caller is in the thread):
//   dm_threads() -> thread_id, other_user, other_name, last_message_at, preview, unread   (blocked members left out)
//   dm_thread_card(p_thread) -> other_id, other_name, other_member_no, i_follow, follows_me, blocked, can_message,
//                               other_read_at   (wave 5)
//   dm_messages(p_thread, p_before, p_limit) -> id, mine, body, attachments, card, created_at, hidden (newest first)
//   dm_open(p_user) -> thread id (reuses the existing one), dm_send(p_thread, p_body, ...), dm_mark_read(p_thread)
//   dm_can_message(p_user): 'ok' | 'youth_rule' | 'messages_off' | 'unavailable' | 'self'. Minor rule (Messages M2):
//   no adult-to-minor private messages either way; only the minor's own linked parent. Blocks either way stop messages.
// Also: member_search(p_q, p_limit), member_lookup(p_member_no), member_card(p_user), social_relation(p_user).

export type Thread = { thread_id: string; other_id: string; other_name: string; last_body: string | null; last_at: string | null; unread: number };

export async function listThreads(): Promise<Loaded<Thread>> {
  const sb = await supabaseServer();
  type Row = { thread_id: string; other_user: string; other_name: string | null; last_message_at: string | null; preview: string | null; unread: number };
  const r = await loadRows<Row>(sb.rpc("dm_threads"));
  return { ...r, rows: r.rows.map((t) => ({ thread_id: t.thread_id, other_id: t.other_user, other_name: t.other_name ?? "Member", last_body: t.preview, last_at: t.last_message_at, unread: t.unread ?? 0 })) };
}
