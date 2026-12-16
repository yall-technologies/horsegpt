import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isMissing, loadRows, type Loaded } from "./safe";

// Direct messages between members (kept apart from AI chat).
// Reads return Loaded<T> ({ rows, state }); a missing function counts as "not switched on yet", not an error.
//
// Assumed backend. Tables in the private lockbox schema (like AI chats), reached only through these
// horsegpt functions (security definer, every one checks the caller is a member of the thread):
//   dm_threads  id uuid, created_by uuid, created_at
//   dm_members  thread_id, user_id, status text ('open'|'request'|'declined'), last_read_at, muted bool
//   dm_messages id uuid, thread_id, sender uuid, body text (<= 2000), media jsonb, sent_at, hidden_at
// Safety rule (in the database, not just here): a first message from someone the recipient does NOT follow
// opens the thread as a 'request' for the recipient. Requests show no read status to the sender, and the sender
// can send nothing more until the recipient accepts. Blocked members can't start or send (blocks table).
// No age rule here: the same request rule protects every member, including riders under 18.
//
// Functions:
//   dm_inbox(p_box text 'inbox'|'requests') -> setof Thread
//   dm_thread_info(p_thread uuid) -> setof Thread (0 rows if not a member)
//   dm_messages(p_thread uuid, p_before timestamptz null, p_limit int) -> setof Message (newest first)
//   dm_mark_read(p_thread uuid)
//   dm_send(p_thread uuid, p_body text) -> uuid   (raises HG_MESSAGE_LIMIT, HG_BLOCKED, HG_NOT_ACCEPTED)
//   dm_start(p_to uuid, p_body text) -> uuid (thread id; reuses an existing thread between the two)
//   dm_answer_request(p_thread uuid, p_accept boolean)
//   member_search(p_q text, p_limit int) -> setof Person  (members and profile owners; never emails or phones)
//   dm_relation(p_user uuid) -> setof { follows_me boolean, i_follow boolean }
// Existing functions used too: member_lookup(p_member_no) -> uuid, member_card(p_user) -> card, blocked_by_me(p_owner) -> bool.

export type ThreadStatus = "open" | "request" | "sent_request" | "declined";
export type Thread = {
  thread_id: string; other_id: string; other_name: string; other_member_no: number | null;
  last_body: string | null; last_at: string | null; last_from_me: boolean; unread: number;
  status: ThreadStatus; blocked: boolean; i_follow: boolean; follows_me: boolean;
};
export type Message = { id: string; from_me: boolean; body: string; sent_at: string; read_at: string | null };
export type Person = { user_id: string; display_name: string; member_no: number | null; follows_me: boolean; i_follow: boolean; context: string | null };

export const MESSAGES_PAGE = 40;

export async function listThreads(box: "inbox" | "requests"): Promise<Loaded<Thread>> {
  const sb = await supabaseServer();
  return loadRows<Thread>(sb.rpc("dm_inbox", { p_box: box }));
}

export async function getThread(id: string): Promise<Loaded<Thread>> {
  const sb = await supabaseServer();
  return loadRows<Thread>(sb.rpc("dm_thread_info", { p_thread: id }));
}

// Oldest first for showing; reads newest-first pages from the database.
export async function listMessages(threadId: string, before?: string | null): Promise<Loaded<Message>> {
  const sb = await supabaseServer();
  const r = await loadRows<Message>(sb.rpc("dm_messages", { p_thread: threadId, p_before: before ?? null, p_limit: MESSAGES_PAGE }));
  return { ...r, rows: [...r.rows].sort((a, b) => a.sent_at.localeCompare(b.sent_at)) };
}

export async function markRead(threadId: string) {
  try {
    const sb = await supabaseServer();
    await sb.rpc("dm_mark_read", { p_thread: threadId });
  } catch { /* reading still works */ }
}

export async function searchMembers(q: string): Promise<Loaded<Person>> {
  const sb = await supabaseServer();
  return loadRows<Person>(sb.rpc("member_search", { p_q: q, p_limit: 20 }));
}

// One person to write to, from a member number or a profile page (its owner).
export async function findRecipient(by: { memberNo?: string; profileSlug?: string; userId?: string }): Promise<Person | null> {
  const sb = await supabaseServer();
  try {
    let userId = by.userId ?? null;
    let context: string | null = null;
    if (!userId && by.memberNo && /^\d{1,12}$/.test(by.memberNo)) {
      const { data } = await sb.rpc("member_lookup", { p_member_no: Number(by.memberNo) });
      userId = (data as string | null) ?? null;
    }
    if (!userId && by.profileSlug) {
      const { data } = await sb.from("profiles").select("owner_id,name").eq("slug", by.profileSlug).maybeSingle();
      userId = (data?.owner_id as string | undefined) ?? null;
      context = data?.name ? `Owner of ${data.name}` : null;
    }
    if (!userId) return null;
    const card = await loadRows<{ user_id: string; display_name: string; member_no: number }>(sb.rpc("member_card", { p_user: userId }));
    const c = card.rows[0];
    if (!c) return null;
    const rel = await loadRows<{ follows_me: boolean; i_follow: boolean }>(sb.rpc("dm_relation", { p_user: userId }));
    const r = rel.rows[0];
    return { user_id: userId, display_name: c.display_name, member_no: c.member_no, follows_me: r?.follows_me ?? false, i_follow: r?.i_follow ?? false, context };
  } catch {
    return null;
  }
}

// ---- writes ----
export type Sent<T = string> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

async function call<T>(fn: string, args: Record<string, unknown>): Promise<Sent<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    const m = error.message ?? "";
    if (isMissing(error)) return { ok: false, missing: true, error: "Messages aren't switched on yet. Nothing was sent." };
    if (m.includes("HG_MESSAGE_LIMIT")) return { ok: false, error: "You've sent a lot of messages today. You can send more tomorrow." };
    if (m.includes("HG_BLOCKED")) return { ok: false, error: "You can't message this member." };
    if (m.includes("HG_NOT_ACCEPTED")) return { ok: false, error: "They haven't accepted your message yet. You can send more once they do." };
    return { ok: false, error: "Not sent. Check your signal and tap Send again." };
  } catch {
    return { ok: false, error: "Not sent. Check your signal and tap Send again." };
  }
}

export const sendMessage = (threadId: string, body: string) => call<string>("dm_send", { p_thread: threadId, p_body: body });
export const startThread = (to: string, body: string) => call<string>("dm_start", { p_to: to, p_body: body });
export const answerRequest = (threadId: string, accept: boolean) => call<null>("dm_answer_request", { p_thread: threadId, p_accept: accept });
