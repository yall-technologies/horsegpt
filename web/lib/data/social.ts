import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isMissing, loadRows, type Loaded } from "./safe";
import type { Audience, Reaction } from "@/lib/social-core";

// Feed, posts, comments, reactions and notifications.
// Every read returns Loaded<T> ({ rows, state }): state "missing" when the table/function isn't built yet
// (screens show "not switched on yet"), "error" when it exists but the call failed.
//
// Assumed backend (schema horsegpt). Nothing here exists yet; another thread builds it.
//   posts      id uuid, author_id uuid (auth.users), body text (<= 3000), media jsonb [{path,kind,name,type}],
//              audience text ('members'|'followers'|'private'), horse_id uuid null (animals), profile_id uuid null (profiles),
//              event_id uuid null (events), result_id uuid null (results), hidden_at timestamptz, created_at timestamptz
//   post_comments  id, post_id, author_id, body (<= 1000), hidden_at, created_at
//   post_reactions post_id, user_id, reaction text ('like'|'well_done'|'helpful'), primary key (post_id, user_id)
//   notifications  id, user_id, kind text ('follow'|'comment'|'mention'|'reaction'|'message_request'|'role_claim'|'result_dispute'|'safety'),
//              actor_id uuid null, body text, link text null (same-site path), created_at, read_at
//   Storage bucket "social" (private): <user id>/<post id>/<n>-<file name>, same layout as the "records" bucket.
// Row security: per audience; hidden rows only to their owner and admins; blocked members' rows hidden from the blocker.
//
// Database functions (security invoker unless noted), all filter blocks and hidden rows:
//   feed_list(p_scope text 'following'|'everyone', p_before timestamptz null, p_limit int) -> setof FeedPost
//     ('following' = posts by people the member follows, and posts tagging a followed farm/page, horse or event)
//   post_get(p_post uuid) -> setof FeedPost (0 rows when hidden, deleted or not allowed)
//   post_comments(p_post uuid, p_limit int) -> setof Comment (oldest first)
//   post_create(p_body text, p_media jsonb, p_audience text, p_horse uuid, p_profile uuid, p_event uuid, p_result uuid, p_id uuid) -> uuid
//     (raises HG_POST_LIMIT past the daily limit; turns @handles into mention notifications)
//   post_delete(p_post uuid), comment_add(p_post uuid, p_body text) -> uuid, comment_delete(p_comment uuid)
//   post_react(p_post uuid, p_reaction text null)  (null takes the member's reaction away)
//   notifications_list(p_limit int) -> setof Notification;  notifications_read_all()
//   result_share_card(p_result uuid) -> setof ResultCard (a result the member can see, to share in a post)
// Tag choices for a new post read tables that exist: animals (own), profiles, events.

export type MediaItem = { path: string; kind: "photo" | "video" | "pdf" | "sheet" | "other"; name: string; type?: string; url?: string | null };
export type ResultCard = { id: string; horse_name: string | null; event_name: string; class_name: string | null; place: number | null; time_text: string | null; event_date: string | null };

export type FeedPost = {
  id: string; author_id: string; author_name: string; author_member_no: number | null; mine: boolean;
  body: string; media: MediaItem[] | null; audience: Audience; created_at: string;
  horse_id: string | null; horse_name: string | null;
  profile_id: string | null; profile_name: string | null; profile_slug: string | null;
  event_id: string | null; event_name: string | null;
  result: ResultCard | null;
  comment_count: number; reactions: Partial<Record<Reaction, number>> | null; my_reaction: Reaction | null;
  reason: string | null; // why it's in the feed: "You follow Cedar Draw Performance Horses"
};
export type Comment = { id: string; author_id: string; author_name: string; author_member_no: number | null; body: string; created_at: string; mine: boolean };
export type Notification = { id: string; kind: string; actor_name: string | null; actor_member_no: number | null; body: string; link: string | null; created_at: string; read_at: string | null };
export type TagOption = { id: string; name: string };

export const FEED_PAGE = 20;
export const SOCIAL_BUCKET = "social";

async function withLinks(posts: FeedPost[]): Promise<FeedPost[]> {
  const paths = posts.flatMap((p) => (p.media ?? []).map((m) => m.path)).filter(Boolean);
  if (!paths.length) return posts;
  const links = await signedLinks(paths);
  return posts.map((p) => ({ ...p, media: (p.media ?? []).map((m) => ({ ...m, url: links[m.path] ?? null })) }));
}

export async function signedLinks(paths: string[]): Promise<Record<string, string>> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.storage.from(SOCIAL_BUCKET).createSignedUrls(paths, 3600);
    return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
  } catch {
    return {};
  }
}

export async function listFeed(scope: "following" | "everyone", before?: string | null): Promise<Loaded<FeedPost>> {
  const sb = await supabaseServer();
  const r = await loadRows<FeedPost>(sb.rpc("feed_list", { p_scope: scope, p_before: before ?? null, p_limit: FEED_PAGE }));
  return { ...r, rows: await withLinks(r.rows) };
}

export async function getPost(id: string): Promise<Loaded<FeedPost>> {
  const sb = await supabaseServer();
  const r = await loadRows<FeedPost>(sb.rpc("post_get", { p_post: id }));
  return { ...r, rows: await withLinks(r.rows) };
}

export async function listComments(postId: string, limit = 20): Promise<Loaded<Comment>> {
  const sb = await supabaseServer();
  return loadRows<Comment>(sb.rpc("post_comments", { p_post: postId, p_limit: limit }));
}

export async function listNotifications(limit = 60): Promise<Loaded<Notification>> {
  const sb = await supabaseServer();
  return loadRows<Notification>(sb.rpc("notifications_list", { p_limit: limit }));
}

export async function getResultCard(id: string): Promise<ResultCard | null> {
  const sb = await supabaseServer();
  const r = await loadRows<ResultCard>(sb.rpc("result_share_card", { p_result: id }));
  return r.rows[0] ?? null;
}

// Choices for "Tag a horse / farm or person / event" on a new post.
export async function tagOptions(userId: string): Promise<{ horses: TagOption[]; profiles: TagOption[]; events: TagOption[] }> {
  const sb = await supabaseServer();
  const [h, p, e] = await Promise.all([
    loadRows<{ id: string; name: string; barn_name: string | null }>(sb.from("animals").select("id,name,barn_name").eq("owner_id", userId).order("name").limit(200)),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").order("name").limit(200)),
    loadRows<{ id: string; name: string }>(sb.from("events").select("id,name").order("starts_on", { ascending: false }).limit(60)),
  ]);
  return {
    horses: h.rows.map((x) => ({ id: x.id, name: x.barn_name ? `${x.name} (${x.barn_name})` : x.name })),
    profiles: p.rows.map((x) => ({ id: x.id, name: x.name })),
    events: e.rows.map((x) => ({ id: x.id, name: x.name })),
  };
}

// ---- writes ----
export type Done<T = null> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };
const NOT_ON = "This isn't switched on yet. Nothing was saved.";
const FAILED = "That didn't go through. Check your signal and try again.";

function fail(error: { code?: string; message?: string }, limitMsg?: string): { ok: false; error: string; missing?: boolean } {
  if (isMissing(error)) return { ok: false, error: NOT_ON, missing: true };
  if (limitMsg && /_LIMIT/.test(error.message ?? "")) return { ok: false, error: limitMsg };
  return { ok: false, error: FAILED };
}

async function call<T>(fn: string, args: Record<string, unknown>, limitMsg?: string): Promise<Done<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (error) return fail(error, limitMsg);
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: FAILED };
  }
}

export async function storePostMedia(userId: string, postId: string, n: number, file: File): Promise<Done<MediaItem>> {
  const sb = await supabaseServer();
  const name = file.name.replace(/[^\w.-]+/g, "_").slice(-80) || "file";
  const path = `${userId}/${postId}/${n}-${name}`;
  const { error } = await sb.storage.from(SOCIAL_BUCKET).upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type || "application/octet-stream", upsert: false });
  if (error) {
    const missing = /bucket not found|not found/i.test(error.message);
    return { ok: false, missing, error: missing ? "Photo and video storage isn't switched on yet, so nothing was posted." : `${file.name} didn't upload. Check your signal and try again.` };
  }
  return { ok: true, data: { path, kind: file.type.startsWith("video/") ? "video" : "photo", name: file.name, type: file.type } };
}

export function createPost(p: { id: string; body: string; media: MediaItem[]; audience: Audience; horse: string | null; profile: string | null; event: string | null; result: string | null }) {
  return call<string>("post_create", {
    p_id: p.id, p_body: p.body, p_media: p.media.map(({ path, kind, name, type }) => ({ path, kind, name, type })), p_audience: p.audience,
    p_horse: p.horse, p_profile: p.profile, p_event: p.event, p_result: p.result,
  }, "You've posted a lot today. You can post again tomorrow.");
}
export const deletePost = (id: string) => call("post_delete", { p_post: id });
export const addComment = (postId: string, body: string) => call<string>("comment_add", { p_post: postId, p_body: body }, "You've commented a lot today. Try again tomorrow.");
export const deleteComment = (id: string) => call("comment_delete", { p_comment: id });
export const reactToPost = (postId: string, reaction: Reaction | null) => call("post_react", { p_post: postId, p_reaction: reaction });
export const readAllNotifications = () => call("notifications_read_all", {});
