import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isMissing, loadRows, type Loaded } from "./safe";

// Direct messages between members (kept apart from AI chat).
// Reads return Loaded<T> ({ rows, state }); a missing function counts as "not switched on yet", not an error.
//
// Real backend (migration 20261216140000_horsegpt_profiles_social.sql). Threads and messages live in the private lockbox
// (dm_threads, dm_members, dm_messages) and are reached only through these horsegpt functions:
//   dm_threads() -> (thread_id, other_user, other_name, last_message_at, preview, unread)   blocked members left out
//   dm_messages(p_thread, p_before, p_limit) -> (id, mine, body, attachments, card, created_at, hidden)  newest first
//   dm_mark_read(p_thread)
//   dm_open(p_user) -> uuid (the thread between the two; raises HG_DM_NOT_ALLOWED: youth_rule | unavailable | self)
//   dm_send(p_thread, p_body, p_attachments, p_card) -> uuid (raises HG_DM_NOT_ALLOWED, HG_RATE_LIMIT: 100 a day)
//   dm_can_message(p_other) -> 'ok' | 'youth_rule' | 'unavailable' | 'self' | 'signed_out'
//   member_search(p_q, p_limit) -> (user_id, member_no, display_name, roles, city, residence_state, photo_path)
//   member_lookup(p_member_no) -> uuid, member_card(p_user) -> card; follows (who follows whom, public rows).
// Migration 20261216230000_horsegpt_screen_gaps.sql adds the rest, used below:
//   dm_inbox(p_box 'main'|'requests') -> the same columns plus last_from_me, other_read_at (read receipt) and state; a first
//   message from someone you don't follow and don't share a team with lands in the other person's Requests box.
//   dm_requests(), dm_answer_request(p_thread, p_accept) -> 'accepted'|'declined', dm_thread_seen(p_thread) -> when the other
//   person last read the thread.
// Safety: blocks either way stop messages; a rider under 18 can only be messaged by people they follow or share a team with.

export type ThreadStatus = "open" | "request" | "sent_request" | "declined";
export type Thread = {
  thread_id: string; other_id: string; other_name: string; other_member_no: number | null;
  last_body: string | null; last_at: string | null; last_from_me: boolean; unread: number;
  status: ThreadStatus; blocked: boolean; i_follow: boolean; follows_me: boolean;
};
export type Message = { id: string; from_me: boolean; body: string; sent_at: string; read_at: string | null };
export type Person = { user_id: string; display_name: string; member_no: number | null; follows_me: boolean; i_follow: boolean; context: string | null };

export const MESSAGES_PAGE = 40;

type ThreadRow = { thread_id: string; other_user: string; other_name: string | null; last_message_at: string | null; preview: string | null; unread: number | null;
  last_from_me: boolean | null; other_read_at: string | null; state: string | null };

// Who follows whom between me and these members (follows rows I can read: mine, and their public ones).
async function relations(ids: string[]): Promise<Map<string, { i_follow: boolean; follows_me: boolean }>> {
  const out = new Map<string, { i_follow: boolean; follows_me: boolean }>();
  if (!ids.length) return out;
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const me = auth.user?.id;
  if (!me) return out;
  const [mine, theirs] = await Promise.all([
    loadRows<{ target_id: string }>(sb.from("follows").select("target_id").eq("follower", me).eq("target_kind", "member").in("target_id", ids)),
    loadRows<{ follower: string }>(sb.from("follows").select("follower").eq("target_kind", "member").eq("target_id", me).in("follower", ids)),
  ]);
  for (const id of ids) out.set(id, { i_follow: mine.rows.some((r) => r.target_id === id), follows_me: theirs.rows.some((r) => r.follower === id) });
  return out;
}

function toThread(t: ThreadRow, rel?: { i_follow: boolean; follows_me: boolean }, memberNo: number | null = null): Thread {
  return {
    thread_id: t.thread_id, other_id: t.other_user, other_name: t.other_name ?? "Member", other_member_no: memberNo,
    last_body: t.preview, last_at: t.last_message_at, last_from_me: Boolean(t.last_from_me), unread: Number(t.unread ?? 0),
    status: t.state === "request" ? "request" : t.state === "declined" ? "declined" : "open", blocked: false, i_follow: rel?.i_follow ?? false, follows_me: rel?.follows_me ?? false,
  };
}

export async function listThreads(box: "inbox" | "requests"): Promise<Loaded<Thread>> {
  const sb = await supabaseServer();
  const r = await loadRows<ThreadRow>(box === "requests" ? sb.rpc("dm_requests") : sb.rpc("dm_inbox", { p_box: "main" }));
  const rel = await relations([...new Set(r.rows.map((t) => t.other_user))].slice(0, 200));
  return { state: r.state, rows: r.rows.map((t) => toThread(t, rel.get(t.other_user))) };
}

export async function getThread(id: string): Promise<Loaded<Thread>> {
  const sb = await supabaseServer();
  const [main, req] = await Promise.all([
    loadRows<ThreadRow>(sb.rpc("dm_inbox", { p_box: "main" })),
    loadRows<ThreadRow>(sb.rpc("dm_requests")),
  ]);
  const t = [...main.rows, ...req.rows].find((x) => x.thread_id === id);
  if (!t) return { rows: [], state: main.state === "ok" ? req.state : main.state };
  const [rel, card] = await Promise.all([
    relations([t.other_user]),
    loadRows<{ member_no: number }>(sb.rpc("member_card", { p_user: t.other_user })),
  ]);
  return { state: "ok", rows: [toThread(t, rel.get(t.other_user), card.rows[0]?.member_no ?? null)] };
}

// Oldest first for showing; reads newest-first pages from the database.
export async function listMessages(threadId: string, before?: string | null): Promise<Loaded<Message>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; mine: boolean; body: string | null; attachments: unknown; created_at: string; hidden: boolean }>(
    sb.rpc("dm_messages", { p_thread: threadId, p_before: before ?? null, p_limit: MESSAGES_PAGE }));
  // Read receipt: the time the other person last read the thread; my messages sent before it were read.
  const seen = await loadRows<string>(sb.rpc("dm_thread_seen", { p_thread: threadId }));
  const seenAt = typeof seen.rows[0] === "string" ? seen.rows[0] : null;
  const rows: Message[] = r.rows.map((m) => ({ id: m.id, from_me: Boolean(m.mine), body: m.hidden ? "(Hidden by HorseGPT)" : m.body ?? "[attachment]",
    sent_at: m.created_at, read_at: m.mine && seenAt && seenAt >= m.created_at ? seenAt : null }));
  return { state: r.state, rows: rows.sort((a, b) => a.sent_at.localeCompare(b.sent_at)) };
}

export async function markRead(threadId: string) {
  try {
    const sb = await supabaseServer();
    await sb.rpc("dm_mark_read", { p_thread: threadId });
  } catch { /* reading still works */ }
}

export async function searchMembers(q: string): Promise<Loaded<Person>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ user_id: string; member_no: number | null; display_name: string; city: string | null; residence_state: string | null }>(
    sb.rpc("member_search", { p_q: q, p_limit: 20 }));
  const rel = await relations(r.rows.map((p) => p.user_id));
  return {
    state: r.state,
    rows: r.rows.map((p) => ({ user_id: p.user_id, display_name: p.display_name, member_no: p.member_no, follows_me: rel.get(p.user_id)?.follows_me ?? false,
      i_follow: rel.get(p.user_id)?.i_follow ?? false, context: [p.city, p.residence_state].filter(Boolean).join(", ") || null })),
  };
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
    const r = (await relations([userId])).get(userId);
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
    if (m.includes("HG_RATE_LIMIT") || m.includes("HG_MESSAGE_LIMIT")) return { ok: false, error: "You've sent a lot of messages today. You can send more tomorrow." };
    if (m.includes("youth_rule")) return { ok: false, error: "Riders under 18 can only message people they follow or share a team with." };
    if (m.includes("HG_DM_NOT_ALLOWED") || m.includes("HG_BLOCKED")) return { ok: false, error: "You can't message this member." };
    return { ok: false, error: "Not sent. Check your signal and tap Send again." };
  } catch {
    return { ok: false, error: "Not sent. Check your signal and tap Send again." };
  }
}

export const sendMessage = (threadId: string, body: string) =>
  call<string>("dm_send", { p_thread: threadId, p_body: body, p_attachments: [], p_card: null });

// Opens (or reuses) the thread between the two members, then sends the first message. Returns the thread id.
export async function startThread(to: string, body: string): Promise<Sent<string>> {
  const opened = await call<string>("dm_open", { p_user: to });
  if (!opened.ok) return opened;
  const sent = await sendMessage(opened.data, body);
  return sent.ok ? { ok: true, data: opened.data } : sent;
}

// Accept or decline a message request (a first message from someone you don't follow waits in Requests).
export async function answerRequest(threadId: string, accept: boolean): Promise<Sent<null>> {
  const r = await call<string>("dm_answer_request", { p_thread: threadId, p_accept: accept });
  return r.ok ? { ok: true, data: null } : r;
}
