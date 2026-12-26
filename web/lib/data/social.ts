import "server-only";
import { forgetCached } from "@core/data/user-cache";
import { supabaseServer } from "@core/supabase/server";
import { memberHandles } from "./handles";
import type { MuteKind } from "@features/trust-safety";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { mediaKind, mediaName, parseAudience, type Audience, type MediaKind, type Reaction } from "@/lib/social-core";
import { stripLocation } from "@core/photos/strip-location";

// Feed, posts, comments, reactions, notifications, follows, mutes and private notes on the live social backend
// (migration 20261216140000_horsegpt_profiles_social.sql + 20261217010000_horsegpt_wave5_social.sql).
// Every read returns Loaded<T> ({ rows, state }): "missing" when the function/table isn't there (screens show
// "not switched on yet"), "error" when the call failed.
//
// Reads: social_posts(scope, before, limit, post, author), social_comments(post, limit), social_notifications(limit),
//   social_relation(user), social_follow_list(user, which, limit), social_my_mutes(), my_notification_prefs(),
//   note_list(kind, id), who_has_me().
// Writes go straight to the tables under row security: posts (body, media text[] of storage paths, audience
//   everyone|followers|team, team_profile_id, share_kind/share_ref/share_snapshot), post_tags (animal|profile|member),
//   post_comments, post_reactions (like|love|congrats), follows, mutes, notification_prefs; and functions
//   notifications_mark_read(ids), note_set(kind, id, note), contact_optout_set(on), report_item, support_ticket_create.
// Photos and videos: private bucket "post-media", path "<user id>/<post folder>/<n>-<file name>"
//   (the database only lets you post files from your own folder; readers need to be able to see the post).

export const SOCIAL_BUCKET = "post-media";
export const FEED_PAGE = 20;

export type MediaItem = { path: string; kind: MediaKind; name: string; type?: string; url?: string | null };
export type Tag = { kind: "animal" | "profile" | "member"; id: string; name: string; slug?: string | null; handle?: string | null };
export type ResultCard = { id: string; horse_name: string | null; event_name: string; class_name: string | null; place: number | null; time_text: string | null; event_date: string | null };
export type EventCard = { id: string; name: string; slug: string | null; starts_on: string | null };

export type FeedPost = {
  id: string; author_id: string; author_name: string; author_handle: string | null; mine: boolean;
  body: string; media: MediaItem[]; audience: Audience; team_name: string | null; created_at: string;
  tags: Tag[]; result: ResultCard | null; event: EventCard | null;
  comment_count: number; reactions: Partial<Record<Reaction, number>>; my_reaction: Reaction | null;
  reason: string | null; // why it's in the feed: "You follow Cedar Draw Performance Horses"
  hidden: boolean; hidden_reason: string | null; // hidden by an admin; reason only for the author
};
export type Comment = { id: string; author_id: string; author_name: string; author_handle: string | null; body: string; created_at: string; mine: boolean; hidden: boolean; hidden_reason: string | null };
export type Notification = { id: string; category: string; kind: string; title: string; body: string | null; link: string | null; actor_name: string | null; created_at: string; read_at: string | null };
export type TagOption = { id: string; name: string };

type PostRow = {
  id: string; author: string; author_name: string; mine: boolean; body: string | null;
  media: string[] | null; audience: Audience; team_profile_id: string | null; team_name: string | null; share_kind: string | null;
  share_ref: string | null; share_snapshot: Record<string, unknown> | null; created_at: string; comments: number;
  reactions: Record<string, number> | null; my_reaction: Reaction | null; tags: Tag[] | null; reason: string | null;
  hidden: boolean; hidden_reason: string | null;
};
const num = (v: number | string | null | undefined) => (v == null ? null : Number(v));

export function toPost(r: PostRow): FeedPost {
  const snap = r.share_snapshot ?? {};
  const str = (k: string) => (typeof snap[k] === "string" ? (snap[k] as string) : null);
  return {
    id: r.id, author_id: r.author, author_name: r.author_name, author_handle: null, mine: r.mine,
    body: r.body ?? "", audience: r.audience, team_name: r.team_name, created_at: r.created_at,
    media: (r.media ?? []).map((path) => ({ path, kind: mediaKind(path), name: mediaName(path) })),
    tags: (r.tags ?? []).map(({ member_no: _n, ...t }: Tag & { member_no?: unknown }) => ({ ...t, handle: null })),
    result: r.share_kind === "result" && r.share_ref ? {
      id: r.share_ref, horse_name: str("horse_name"), event_name: str("event_name") ?? "Result", class_name: str("class_name"),
      place: typeof snap.place === "number" ? snap.place : null, time_text: str("time_text"), event_date: str("event_date"),
    } : null,
    event: r.share_kind === "event" && r.share_ref ? { id: r.share_ref, name: str("name") ?? "Event", slug: str("slug"), starts_on: str("starts_on") } : null,
    comment_count: r.comments ?? 0, reactions: r.reactions ?? {}, my_reaction: r.my_reaction ?? null, reason: r.reason,
    hidden: Boolean(r.hidden), hidden_reason: r.hidden_reason,
  };
}

async function withHandles(posts: FeedPost[]): Promise<FeedPost[]> {
  const ids = posts.flatMap((p) => [p.author_id, ...p.tags.filter((t) => t.kind === "member").map((t) => t.id)]);
  const h = await memberHandles(ids);
  return posts.map((p) => ({ ...p, author_handle: h.get(p.author_id) ?? null,
    tags: p.tags.map((t) => (t.kind === "member" ? { ...t, handle: h.get(t.id) ?? null } : t)) }));
}

async function withLinks(posts: FeedPost[]): Promise<FeedPost[]> {
  const paths = posts.flatMap((p) => p.media.map((m) => m.path)).filter(Boolean);
  if (!paths.length) return posts;
  const links = await signedLinks(paths);
  return posts.map((p) => ({ ...p, media: p.media.map((m) => ({ ...m, url: links[m.path] ?? null })) }));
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

async function posts(args: { p_scope: string; p_before?: string | null; p_limit?: number; p_post?: string; p_author?: string }): Promise<Loaded<FeedPost>> {
  const sb = await supabaseServer();
  const r = await loadRows<PostRow>(sb.rpc("social_posts", { p_scope: args.p_scope, p_before: args.p_before ?? null, p_limit: args.p_limit ?? FEED_PAGE, p_post: args.p_post, p_author: args.p_author }));
  return { ...r, rows: await withLinks(await withHandles(r.rows.map(toPost))) };
}
export const listFeed = (scope: "following" | "everyone", before?: string | null) => posts({ p_scope: scope, p_before: before ?? null });
export const getPost = (id: string) => posts({ p_scope: "post", p_post: id, p_limit: 1 });
export const listMemberPosts = (userId: string, before?: string | null) => posts({ p_scope: "author", p_author: userId, p_before: before ?? null });

type CommentRow = Omit<Comment, "author_id" | "author_handle"> & { author: string };
export async function listComments(postId: string, limit = 20): Promise<Loaded<Comment>> {
  const sb = await supabaseServer();
  const r = await loadRows<CommentRow>(sb.rpc("social_comments", { p_post: postId, p_limit: limit }));
  const h = await memberHandles(r.rows.map((c) => c.author));
  return { ...r, rows: r.rows.map(({ author, ...c }) => ({ ...c, author_id: author, author_handle: h.get(author) ?? null })) };
}

export async function listNotifications(limit = 60): Promise<Loaded<Notification>> {
  const sb = await supabaseServer();
  const r = await loadRows<Notification & { actor_member_no?: unknown }>(sb.rpc("social_notifications", { p_limit: limit }));
  return { ...r, rows: r.rows.map(({ actor_member_no: _n, ...n }) => n) };
}

// A result the member can see, to share in a post. Names of riders are never copied (children ride too).
export async function getResultCard(id: string): Promise<ResultCard | null> {
  const sb = await supabaseServer();
  type Row = { id: string; place: number | null; time_text: string | null; horse_name: string | null; events: { name: string; starts_on: string | null } | null; classes: { name: string } | null };
  const r = await loadRows<Row>(sb.from("results").select("id,place,time_text,horse_name,events(name,starts_on),classes(name)").eq("id", id).limit(1));
  const x = r.rows[0];
  if (!x) return null;
  return { id: x.id, place: x.place, time_text: x.time_text, horse_name: x.horse_name, event_name: x.events?.name ?? "Result", class_name: x.classes?.name ?? null, event_date: x.events?.starts_on ?? null };
}
export async function getEventCard(id: string): Promise<EventCard | null> {
  const sb = await supabaseServer();
  const r = await loadRows<EventCard>(sb.from("events").select("id,name,slug,starts_on").eq("id", id).limit(1));
  return r.rows[0] ?? null;
}

// Choices for "Tag a horse / farm or person / event" and the farm teams the member can post to.
export async function tagOptions(userId: string): Promise<{ horses: TagOption[]; profiles: TagOption[]; events: TagOption[]; teams: TagOption[] }> {
  const sb = await supabaseServer();
  const [h, p, e, own, on] = await Promise.all([
    loadRows<{ id: string; name: string; barn_name: string | null }>(sb.from("animals").select("id,name,barn_name").eq("owner_id", userId).order("name").limit(200)),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("is_minor", false).order("name").limit(200)),
    loadRows<{ id: string; name: string }>(sb.from("events").select("id,name").order("starts_on", { ascending: false }).limit(60)),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("owner_id", userId).in("kind", ["farm", "business", "organization", "producer"]).order("name").limit(50)),
    loadRows<{ profile_id: string; profiles: { name: string } | null }>(sb.from("org_members").select("profile_id,profiles(name)").eq("user_id", userId).eq("status", "active").limit(50)),
  ]);
  const teams = new Map<string, string>();
  for (const x of own.rows) teams.set(x.id, x.name);
  for (const x of on.rows) if (x.profiles?.name) teams.set(x.profile_id, x.profiles.name);
  return {
    horses: h.rows.map((x) => ({ id: x.id, name: x.barn_name && x.barn_name !== x.name ? `${x.name} (${x.barn_name})` : x.name })),
    profiles: p.rows.map((x) => ({ id: x.id, name: x.name })),
    events: e.rows.map((x) => ({ id: x.id, name: x.name })),
    teams: [...teams].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// ---- relation between me and another member ----
export type Relation = { i_follow: boolean; follows_me: boolean; muted: boolean; blocked: boolean; can_message: string };
export async function getRelation(userId: string): Promise<Relation | null> {
  const sb = await supabaseServer();
  const r = await loadRows<Relation>(sb.rpc("social_relation", { p_user: userId }));
  return r.rows[0] ?? null;
}
export type FollowRow = { kind: "member" | "profile" | "animal"; id: string; name: string | null; handle: string | null; slug: string | null; followed_at: string };
export async function listFollows(userId: string, which: "followers" | "following"): Promise<Loaded<FollowRow>> {
  const sb = await supabaseServer();
  const r = await loadRows<FollowRow & { member_no?: unknown }>(sb.rpc("social_follow_list", { p_user: userId, p_which: which, p_limit: 300 }));
  const h = await memberHandles(r.rows.filter((x) => x.kind === "member").map((x) => x.id));
  return { ...r, rows: r.rows.map(({ member_no: _n, ...x }) => ({ ...x, handle: x.kind === "member" ? h.get(x.id) ?? null : null })) };
}
export type MuteRow = { target_kind: MuteKind; target_id: string; name: string; handle: string | null; slug: string | null; created_at: string };
export async function listMutes(): Promise<Loaded<MuteRow>> {
  const sb = await supabaseServer();
  const r = await loadRows<MuteRow & { member_no?: unknown }>(sb.rpc("social_my_mutes"));
  const h = await memberHandles(r.rows.filter((x) => x.target_kind === "member").map((x) => x.target_id));
  return { ...r, rows: r.rows.map(({ member_no: _n, ...x }) => ({ ...x, handle: x.target_kind === "member" ? h.get(x.target_id) ?? null : null })) };
}
export type MemberProfile = { user_id: string; display_name: string; competes_as: string | null; roles: string[]; city: string | null; residence_state: string | null; photo_path: string | null; member_since: string; is_minor: boolean; followers: number; following: number; i_follow: boolean; connected: boolean };
export async function getMemberProfile(userId: string): Promise<Loaded<MemberProfile>> {
  const sb = await supabaseServer();
  const r = await loadRows<MemberProfile & { member_no?: unknown }>(sb.rpc("member_profile", { p_user: userId }));
  return { ...r, rows: r.rows.map(({ member_no: _n, ...x }) => x) };
}
export async function getNote(kind: "member" | "profile" | "animal", id: string): Promise<Loaded<{ note: string; updated_at: string }>> {
  const sb = await supabaseServer();
  return loadRows<{ note: string; updated_at: string }>(sb.rpc("note_list", { p_kind: kind, p_id: id }));
}
export type Pref = { category: string; in_app: boolean; email: boolean; push?: boolean };
export async function listPrefs(withPhones: boolean): Promise<Loaded<Pref>> {
  const sb = await supabaseServer();
  if (!withPhones) return loadRows<Pref>(sb.rpc("my_notification_prefs"));
  const [prefs, phones] = await Promise.all([
    loadRows<Pref>(sb.rpc("my_notification_prefs")),
    loadRows<{ category: string; push: boolean }>(sb.from("notification_prefs").select("category, push")),
  ]);
  // No phone column yet: leave it out, and the form shows only the app and email.
  if (phones.state !== "ok") return prefs;
  const chosen = new Map(phones.rows.map((p) => [p.category, p.push]));
  return { ...prefs, rows: prefs.rows.map((p) => ({ ...p, push: chosen.get(p.category) ?? true })) };
}
export type Holder = { source: "team" | "barn"; page_id: string; page_name: string; page_slug: string | null; role: string; since: string; opted_out: boolean };
export async function whoHasMe(): Promise<Loaded<Holder> & { optedOut: boolean }> {
  const sb = await supabaseServer();
  const [r, o] = await Promise.all([
    loadRows<Holder>(sb.rpc("who_has_me")),
    loadRows<{ all_businesses: boolean }>(sb.from("contact_optouts").select("all_businesses").limit(1)),
  ]);
  return { ...r, optedOut: Boolean(o.rows[0]?.all_businesses) };
}

// ---- writes ----
export type Done<T = null> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };
const NOT_ON = "This isn't switched on yet. Nothing was saved.";
const FAILED = "That didn't go through. Check your signal and try again.";

export function fail(error: { code?: string; message?: string }, limitMsg?: string): { ok: false; error: string; missing?: boolean } {
  if (isMissing(error)) return { ok: false, error: NOT_ON, missing: true };
  if (limitMsg && /_LIMIT/.test(error.message ?? "")) return { ok: false, error: limitMsg };
  return { ok: false, error: FAILED };
}
async function run<T>(fn: (sb: Awaited<ReturnType<typeof supabaseServer>>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>, limitMsg?: string): Promise<Done<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await fn(sb);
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
  const { error } = await sb.storage.from(SOCIAL_BUCKET).upload(path, stripLocation(new Uint8Array(await file.arrayBuffer())).bytes, { contentType: file.type || "application/octet-stream", upsert: false });
  if (error) {
    const missing = /bucket not found/i.test(error.message);
    const badType = /mime|type/i.test(error.message);
    return { ok: false, missing, error: missing ? "Photo and video storage isn't switched on yet, so nothing was posted." : badType ? `${file.name} can't be posted. Use a JPG, PNG or WebP photo, or an MP4 or MOV video.` : `${file.name} didn't upload. Check your signal and try again.` };
  }
  return { ok: true, data: { path, kind: file.type.startsWith("video/") ? "video" : "photo", name: file.name, type: file.type } };
}

// New post. audience is "everyone" | "followers" | "team:<page id>". A result (or else an event) is shared as a card;
// a horse and a page are tagged. Returns the new post's id.
export async function createPost(p: { id: string; body: string; media: MediaItem[]; audience: string; horse: string | null; profile: string | null; event: string | null; result: string | null }): Promise<Done<string>> {
  const aud = parseAudience(p.audience);
  if (!aud) return { ok: false, error: "Pick who can see this post." };
  const result = p.result ? await getResultCard(p.result) : null;
  const event = !result && p.event ? await getEventCard(p.event) : null;
  const share: { kind: string | null; ref: string | null; snap: Record<string, unknown> | null } = result
    ? { kind: "result", ref: result.id, snap: { horse_name: result.horse_name, event_name: result.event_name, class_name: result.class_name, place: result.place, time_text: result.time_text, event_date: result.event_date } }
    : event ? { kind: "event", ref: event.id, snap: { name: event.name, slug: event.slug, starts_on: event.starts_on } } : { kind: null, ref: null, snap: null };
  const made = await run<{ id: string }>((sb) => sb.from("posts").insert({
    body: p.body || null, media: p.media.map((m) => m.path), audience: aud.audience, team_profile_id: aud.team,
    share_kind: share.kind, share_ref: share.ref, share_snapshot: share.snap,
  }).select("id").single(), "You've posted a lot today. You can post again tomorrow.");
  if (!made.ok) return made;
  const id = made.data.id;
  const tags = [p.horse ? { post_id: id, tag_kind: "animal", tag_id: p.horse } : null, p.profile ? { post_id: id, tag_kind: "profile", tag_id: p.profile } : null].filter((t) => t !== null);
  if (tags.length) {
    try { const sb = await supabaseServer(); await sb.from("post_tags").insert(tags); } catch { /* the post is up; a tag that can't be added is left off */ }
  }
  return { ok: true, data: id };
}
export const deletePost = (id: string) => run((sb) => sb.from("posts").delete().eq("id", id));
export const addComment = (postId: string, body: string) =>
  run((sb) => sb.from("post_comments").insert({ post_id: postId, body }), "You've commented a lot today. Try again tomorrow.");
export const deleteComment = (id: string) => run((sb) => sb.from("post_comments").delete().eq("id", id));

// Set (or with null, take away) my reaction to a post.
export async function reactToPost(postId: string, reaction: Reaction | null): Promise<Done> {
  if (!reaction) return run((sb) => sb.from("post_reactions").delete().eq("post_id", postId));
  const upd = await run<{ post_id: string }[]>((sb) => sb.from("post_reactions").update({ kind: reaction }).eq("post_id", postId).select("post_id"));
  if (!upd.ok) return upd;
  if (upd.data?.length) return { ok: true, data: null };
  return run((sb) => sb.from("post_reactions").insert({ post_id: postId, kind: reaction }));
}
export const readAllNotifications = () => { forgetCached("unread:"); return run((sb) => sb.rpc("notifications_mark_read", { p_ids: null })); };

export async function setFollowRow(kind: "member" | "profile" | "animal" | "event", id: string, on: boolean): Promise<Done> {
  if (!on) return run<null>((sb) => sb.from("follows").delete().eq("target_kind", kind).eq("target_id", id));
  const r = await run<null>((sb) => sb.from("follows").insert({ target_kind: kind, target_id: id }), "You've followed a lot today. Try again tomorrow.");
  if (!r.ok && !r.missing) {
    // already following counts as done
    const sb = await supabaseServer();
    const { data } = await sb.from("follows").select("id").eq("target_kind", kind).eq("target_id", id).limit(1);
    if (data?.length) return { ok: true, data: null };
  }
  return r;
}
export function setMute(kind: MuteKind, id: string, on: boolean): Promise<Done> {
  const table = kind === "group" || kind === "chat" ? "muted_places" : "mutes";
  return on
    ? run(async (sb) => {
        const r = await sb.from(table).insert({ target_kind: kind, target_id: id });
        return r.error?.code === "23505" ? { data: null, error: null } : r; // already muted
      })
    : run((sb) => sb.from(table).delete().eq("target_kind", kind).eq("target_id", id));
}
export const setNote = (kind: "member" | "profile" | "animal", id: string, note: string) =>
  run((sb) => sb.rpc("note_set", { p_kind: kind, p_id: id, p_note: note }));
// Members may update only in_app and email on a saved row, so: update, and insert when there was no row yet.
export async function setPref(category: string, inApp: boolean, email: boolean, push?: boolean): Promise<Done> {
  const set = { in_app: inApp, email, ...(push === undefined ? {} : { push }) };
  const upd = await run<{ category: string }[]>((sb) => sb.from("notification_prefs").update(set).eq("category", category).select("category"));
  if (!upd.ok || upd.data?.length) return upd.ok ? { ok: true, data: null } : upd;
  return run((sb) => sb.from("notification_prefs").insert(push === undefined ? { category, in_app: inApp, email } : { category, in_app: inApp, email, push }));
}
export const setContactOptOut = (on: boolean) => run<number>((sb) => sb.rpc("contact_optout_set", { p_on: on }));
