import "server-only";
import { memberHandles } from "./handles";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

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
export type ThreadCard = {
  thread_id: string; other_id: string; other_name: string; other_handle: string | null; i_follow: boolean; follows_me: boolean;
  blocked: boolean; can_message: string; other_read_at: string | null;
};
export type Message = { id: string; from_me: boolean; body: string; sent_at: string; hidden: boolean };
export type Person = { user_id: string; display_name: string; context: string | null; follows_me?: boolean; can_message?: string };

export const MESSAGES_PAGE = 40;

export async function listThreads(): Promise<Loaded<Thread>> {
  const sb = await supabaseServer();
  type Row = { thread_id: string; other_user: string; other_name: string | null; last_message_at: string | null; preview: string | null; unread: number };
  const r = await loadRows<Row>(sb.rpc("dm_threads"));
  return { ...r, rows: r.rows.map((t) => ({ thread_id: t.thread_id, other_id: t.other_user, other_name: t.other_name ?? "Member", last_body: t.preview, last_at: t.last_message_at, unread: t.unread ?? 0 })) };
}

export async function getThread(id: string): Promise<Loaded<ThreadCard>> {
  const sb = await supabaseServer();
  const r = await loadRows<ThreadCard & { other_member_no?: unknown }>(sb.rpc("dm_thread_card", { p_thread: id }));
  const h = await memberHandles(r.rows.map((t) => t.other_id));
  return { ...r, rows: r.rows.map(({ other_member_no: _n, ...t }) => ({ ...t, other_handle: h.get(t.other_id) ?? null })) };
}

// Oldest first for showing; reads newest-first pages from the database.
export async function listMessages(threadId: string, before?: string | null): Promise<Loaded<Message>> {
  const sb = await supabaseServer();
  type Row = { id: string; mine: boolean; body: string | null; created_at: string; hidden: boolean };
  const r = await loadRows<Row>(sb.rpc("dm_messages", { p_thread: threadId, p_before: before ?? null, p_limit: MESSAGES_PAGE }));
  const rows = r.rows.map((m) => ({ id: m.id, from_me: m.mine, body: m.body ?? "", sent_at: m.created_at, hidden: Boolean(m.hidden) }));
  return { ...r, rows: rows.sort((a, b) => a.sent_at.localeCompare(b.sent_at)) };
}

export async function markRead(threadId: string) {
  try {
    const sb = await supabaseServer();
    await sb.rpc("dm_mark_read", { p_thread: threadId });
  } catch { /* reading still works */ }
}

export async function searchMembers(q: string): Promise<Loaded<Person>> {
  const sb = await supabaseServer();
  type Row = { user_id: string; member_no: number | string; display_name: string; roles: string[] | null; city: string | null; residence_state: string | null;
    public_handle?: string | null; full_name?: string | null; is_test?: boolean };
  // member_search_handles also matches handles and names test accounts in full; the older member_search is the fallback until it is switched on.
  let r = await loadRows<Row>(sb.rpc("member_search_handles", { p_q: q, p_limit: 20 }));
  if (r.state === "missing") r = await loadRows<Row>(sb.rpc("member_search", { p_q: q, p_limit: 20 }));
  return {
    ...r,
    rows: r.rows.map((p) => ({
      user_id: p.user_id, display_name: p.full_name ? `${p.full_name} (test account)` : p.display_name,
      context: [p.public_handle ? `@${p.public_handle}` : null, p.roles?.slice(0, 2).join(", "), [p.city, p.residence_state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || null,
    })),
  };
}

// One person to write to, from a member number, a profile page (its owner) or a user id.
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
    const [card, rel] = await Promise.all([
      loadRows<{ user_id: string; display_name: string; member_no: number | string }>(sb.rpc("member_card", { p_user: userId })),
      loadRows<{ follows_me: boolean; can_message: string }>(sb.rpc("social_relation", { p_user: userId })),
    ]);
    const c = card.rows[0];
    if (!c) return null;
    const r = rel.rows[0];
    return { user_id: userId, display_name: c.display_name, context, follows_me: r?.follows_me ?? false, can_message: r?.can_message ?? "ok" };
  } catch {
    return null;
  }
}

// ---- writes ----
export type Sent<T = string> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

export function sendError(error: { code?: string; message?: string }): { ok: false; error: string; missing?: boolean } {
  const m = error.message ?? "";
  if (isMissing(error)) return { ok: false, missing: true, error: "Messages aren't switched on yet. Nothing was sent." };
  if (m.includes("HG_RATE_LIMIT")) return { ok: false, error: "You've sent a lot of messages today. You can send more tomorrow." };
  if (m.includes("youth_rule")) return { ok: false, error: "Members under 18 can only message adults who are their linked parent." };
  if (m.includes("messages_off")) return { ok: false, error: "Messages are off for this member. A parent turned them off." };
  if (m.includes("HG_DM_NOT_ALLOWED")) return { ok: false, error: "You can't message this member." };
  return { ok: false, error: "Not sent. Check your signal and tap Send again." };
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<Sent<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (error) return sendError(error);
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Not sent. Check your signal and tap Send again." };
  }
}

export const sendMessage = (threadId: string, body: string) => call<string>("dm_send", { p_thread: threadId, p_body: body });
// Opens (or reuses) the conversation with a member, then sends the first message. Returns the thread id.
export async function startThread(to: string, body: string): Promise<Sent<string>> {
  const t = await call<string>("dm_open", { p_user: to });
  if (!t.ok) return t;
  const s = await sendMessage(t.data, body);
  return s.ok ? { ok: true, data: t.data } : s;
}
export const deleteMessage = (id: string) => call<null>("dm_delete_message", { p_id: id });
