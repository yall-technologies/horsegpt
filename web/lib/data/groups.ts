import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { friendlyError } from "@/lib/groups-core";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { memberHandles } from "./handles";

// Groups, clubs and teams; group posts and chat; barn announcements; ride cards and stats.
// Backend: supabase/migrations/20261217020000_horsegpt_wave5_groups.sql (functions named below).
// Reads return Loaded<T>; a missing function means "not switched on yet", never an error.

export type GroupPage = {
  id: string; slug: string; name: string; kind: string; about: string | null; city: string | null; state: string | null;
  join_rule: "open" | "ask" | "invite"; visibility: "members" | "hidden"; donate_url: string | null; animal_id: string | null;
  animal_name: string | null; owner_id: string; member_count: number; my_role: "owner" | "admin" | "member" | null;
  my_status: "active" | "requested" | "invited" | null; pending_requests: number; created_at: string; hidden: boolean;
};
export type MyGroup = {
  id: string; slug: string; name: string; kind: string; member_count: number; my_role: string;
  my_status: "active" | "requested" | "invited"; last_activity: string | null; unread: number;
};
export type FoundGroup = {
  id: string; slug: string; name: string; kind: string; about: string | null; city: string | null; state: string | null;
  join_rule: string; member_count: number; my_status: string | null;
};
export type GroupMember = {
  user_id: string; display_name: string; handle: string | null; role: string; status: string; request_note: string | null;
  joined_at: string | null; is_me: boolean; can_message: boolean; is_young: boolean;
};
export type GroupPost = {
  id: string; author: string; author_name: string; body: string | null; share_kind: "ride" | "ride_stats" | null;
  share_snapshot: Record<string, unknown> | null; created_at: string; mine: boolean; can_delete: boolean;
};
export type ChatMessage = { id: string; sender: string; sender_name: string; mine: boolean; body: string; created_at: string };
export type RideStats = { month: string; rides: number; minutes: number; distance_m: number; horses: number };
export type Ride = { id: string; on_date: string; kind: string; minutes: number | null; distance_m: number | null; what: string | null; horse_name: string | null };
export type AnnounceBarn = { barn_id: string; name: string; slug: string; clients: number; staff: number };
export type Announcement = {
  id: string; barn_id: string; barn_name: string; audience: string; title: string; body: string; sender_id: string; sender_name: string;
  sent_count: number | null; created_at: string; mine: boolean;
};

export const POSTS_PAGE = 20;
export const CHAT_PAGE = 50;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, args));
}

export const getGroup = (slug: string) => rpc<GroupPage>("group_page", { p_slug: slug });
export const myGroups = () => rpc<MyGroup>("my_groups");
export const findGroups = (q: string, state: string | null, kind: string | null) =>
  rpc<FoundGroup>("group_search", { p_q: q || null, p_state: state, p_kind: kind, p_limit: 40 });
export async function groupMembers(groupId: string): Promise<Loaded<GroupMember>> {
  const r = await rpc<GroupMember & { member_no?: unknown }>("group_member_list", { p_group: groupId });
  const h = await memberHandles(r.rows.map((m) => m.user_id));
  return { ...r, rows: r.rows.map(({ member_no: _n, ...m }) => ({ ...m, handle: h.get(m.user_id) ?? null })) };
}
export const groupPosts = (groupId: string, before?: string | null) =>
  rpc<GroupPost>("group_post_list", { p_group: groupId, p_before: before ?? null, p_limit: POSTS_PAGE });

// Oldest first for showing.
export async function chatMessages(groupId: string, before?: string | null): Promise<Loaded<ChatMessage>> {
  const r = await rpc<ChatMessage>("group_chat_messages", { p_group: groupId, p_before: before ?? null, p_limit: CHAT_PAGE });
  return { ...r, rows: [...r.rows].sort((a, b) => a.created_at.localeCompare(b.created_at)) };
}
export async function markChatRead(groupId: string) {
  try {
    const sb = await supabaseServer();
    await sb.rpc("group_chat_mark_read", { p_group: groupId });
  } catch { /* reading still works */ }
}

export const rideStats = () => rpc<RideStats>("ride_stats", { p_month: null });
export const recentRides = () => rpc<Ride>("my_recent_rides", { p_limit: 20 });
// Horses I can start an owners group for (I own them, or I'm an active owner/co-owner on file).
export async function myOwnedHorses(): Promise<Loaded<{ id: string; name: string }>> {
  const sb = await supabaseServer();
  const { data: me } = await sb.auth.getUser();
  if (!me.user) return { rows: [], state: "ok" };
  return loadRows<{ id: string; name: string }>(sb.from("animals").select("id,name").eq("owner_id", me.user.id).order("name").limit(200));
}

export const announceBarns = () => rpc<AnnounceBarn>("my_announce_barns");
export const announcements = (barn: string | null) => rpc<Announcement>("barn_announcements_list", { p_barn: barn, p_limit: 100 });

// ---- writes ----
export type Done<T = unknown> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

export async function call<T>(fn: string, args: Record<string, unknown>, fallback?: string): Promise<Done<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    if (isMissing(error)) return { ok: false, missing: true, error: "This isn't switched on yet. Nothing was changed." };
    return { ok: false, error: friendlyError(error.message, fallback) };
  } catch {
    return { ok: false, error: fallback ?? "That didn't work. Check your signal and try again." };
  }
}

/** A group I'm in, by its id. */
export async function getGroupById(id: string): Promise<{ id: string; name: string; slug: string } | null> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; name: string; slug: string }>(sb.from("groups").select("id,name,slug").eq("id", id).limit(1));
  return r.rows[0] ?? null;
}
