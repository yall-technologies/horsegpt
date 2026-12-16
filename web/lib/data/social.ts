import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isMissing, loadRows, type Loaded } from "./safe";
import type { Audience, Reaction } from "@/lib/social-core";

// Feed, posts, comments, reactions and notifications.
// Every read returns Loaded<T> ({ rows, state }): state "missing" when the table/function isn't built yet
// (screens show "not switched on yet"), "error" when it exists but the call failed.
//
// Real backend (migration 20261216140000_horsegpt_profiles_social.sql), row security on every table:
//   posts (id, author, body <= 5000, media text[] of paths in the private "post-media" bucket (<author id>/...),
//          audience 'everyone'|'followers'|'team', team_profile_id, share_kind 'chat_answer'|'profile'|'animal'|'result'|
//          'event'|'listing', share_ref, share_snapshot jsonb, created_at, hidden_at). Members insert body, media, audience,
//          team_profile_id, share_*; delete their own. 30 a day (HG_RATE_LIMIT).
//   post_tags (post_id, tag_kind 'member'|'profile'|'animal', tag_id), post_comments (id, post_id, author, body <= 2000,
//          created_at, hidden_at; 100 a day), post_reactions (post_id, user_id, kind 'like'|'love'|'congrats').
//   my_feed(p_before, p_limit) -> (id, author, author_name, body, media, audience, team_profile_id, share_kind, share_ref,
//          share_snapshot, created_at, comments, reactions, my_reaction, hidden)  = the Following feed.
//   notifications (id, user_id, category, kind, title, body, link, actor, ref_kind, ref_id, created_at, read_at);
//          notifications_mark_read(p_ids null = all). member_card(p_user) for names.
// Migration 20261216230000_horsegpt_screen_gaps.sql: audience also 'only_me', reactions also 'helpful' and 'well_done', post_tags also
// tag_kind 'event' (post_tag_insert checks the member can see the event).
// How the screens' words map: audience members->everyone, followers->followers, private ("Only me")->only_me; reactions are saved
// under their own names (older posts may still hold 'congrats' = well done and 'love' = helpful); notification links /posts/<id> open /feed/<id>.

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
export const SOCIAL_BUCKET = "post-media";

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

type PostRow = { id: string; author: string; body: string | null; media: string[] | null; audience: string; share_kind: string | null;
  share_ref: string | null; share_snapshot: Record<string, unknown> | null; created_at: string };
const POST_COLS = "id,author,body,media,audience,share_kind,share_ref,share_snapshot,created_at";

const REACTION_IN: Record<string, Reaction> = { like: "like", well_done: "well_done", helpful: "helpful", congrats: "well_done", love: "helpful" };
const REACTION_OUT: Record<Reaction, string> = { like: "like", well_done: "well_done", helpful: "helpful" };
const AUDIENCE_IN: Record<string, Audience> = { everyone: "members", followers: "followers", only_me: "private", team: "team" as Audience };
const mediaKind = (path: string): MediaItem["kind"] => (/\.(mp4|mov|m4v|webm|avi)$/i.test(path) ? "video" : /\.pdf$/i.test(path) ? "pdf" : "photo");

// Names and member numbers for authors and actors.
async function cards(ids: string[]): Promise<Map<string, { name: string; member_no: number | null }>> {
  const sb = await supabaseServer();
  const uniq = [...new Set(ids.filter(Boolean))].slice(0, 100);
  const out = new Map<string, { name: string; member_no: number | null }>();
  await Promise.all(uniq.map(async (id) => {
    const r = await loadRows<{ display_name: string; member_no: number }>(sb.rpc("member_card", { p_user: id }));
    if (r.rows[0]) out.set(id, { name: r.rows[0].display_name, member_no: r.rows[0].member_no });
  }));
  return out;
}

// Turns post rows into what the cards show: author, tags, shared result or event, counts and my reaction.
async function enrich(rows: PostRow[], counts?: Map<string, { comments: number; reactions: number; mine: string | null }>): Promise<FeedPost[]> {
  if (!rows.length) return [];
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const me = auth.user?.id ?? "";
  const ids = rows.map((r) => r.id);
  const [tags, people, reacts, comments] = await Promise.all([
    loadRows<{ post_id: string; tag_kind: string; tag_id: string }>(sb.from("post_tags").select("post_id,tag_kind,tag_id").in("post_id", ids)),
    cards(rows.map((r) => r.author)),
    counts ? Promise.resolve(null) : loadRows<{ post_id: string; user_id: string; kind: string }>(sb.from("post_reactions").select("post_id,user_id,kind").in("post_id", ids).limit(5000)),
    counts ? Promise.resolve(null) : loadRows<{ post_id: string }>(sb.from("post_comments").select("post_id").in("post_id", ids).limit(5000)),
  ]);
  const animalIds = tags.rows.filter((t) => t.tag_kind === "animal").map((t) => t.tag_id);
  const profileIds = tags.rows.filter((t) => t.tag_kind === "profile").map((t) => t.tag_id);
  const eventIds = [...rows.filter((r) => r.share_kind === "event" && r.share_ref).map((r) => r.share_ref as string),
    ...tags.rows.filter((t) => t.tag_kind === "event").map((t) => t.tag_id)];
  const [animals, profiles, events] = await Promise.all([
    animalIds.length ? loadRows<{ id: string; name: string }>(sb.from("animals").select("id,name").in("id", animalIds)) : null,
    profileIds.length ? loadRows<{ id: string; name: string; slug: string }>(sb.from("profiles").select("id,name,slug").in("id", profileIds)) : null,
    eventIds.length ? loadRows<{ id: string; name: string }>(sb.from("events").select("id,name").in("id", eventIds)) : null,
  ]);
  return rows.map((r) => {
    const t = tags.rows.filter((x) => x.post_id === r.id);
    const horse = t.find((x) => x.tag_kind === "animal");
    const page = t.find((x) => x.tag_kind === "profile");
    const prof = page ? profiles?.rows.find((p) => p.id === page.tag_id) : undefined;
    const eventTag = t.find((x) => x.tag_kind === "event");
    const ev = eventTag ? events?.rows.find((e) => e.id === eventTag.tag_id) : r.share_kind === "event" ? events?.rows.find((e) => e.id === r.share_ref) : undefined;
    const snap = r.share_snapshot ?? {};
    const c = counts?.get(r.id);
    const myReact = c ? c.mine : reacts?.rows.find((x) => x.post_id === r.id && x.user_id === me)?.kind ?? null;
    const byKind: Partial<Record<Reaction, number>> = {};
    for (const x of reacts?.rows.filter((y) => y.post_id === r.id) ?? []) {
      const k = REACTION_IN[x.kind];
      if (k) byKind[k] = (byKind[k] ?? 0) + 1;
    }
    return {
      id: r.id, author_id: r.author, author_name: people.get(r.author)?.name ?? "Member", author_member_no: people.get(r.author)?.member_no ?? null,
      mine: r.author === me, body: r.body ?? "", media: (r.media ?? []).map((path) => ({ path, kind: mediaKind(path), name: path.split("/").pop() ?? "file" })),
      audience: AUDIENCE_IN[r.audience] ?? "members", created_at: r.created_at,
      horse_id: horse?.tag_id ?? null, horse_name: horse ? animals?.rows.find((a) => a.id === horse.tag_id)?.name ?? null : null,
      profile_id: page?.tag_id ?? null, profile_name: prof?.name ?? null, profile_slug: prof?.slug ?? null,
      event_id: ev?.id ?? null, event_name: ev?.name ?? null,
      result: r.share_kind === "result" && r.share_ref ? {
        id: r.share_ref, horse_name: (snap.horse_name as string) ?? null, event_name: String(snap.event_name ?? ""), class_name: (snap.class_name as string) ?? null,
        place: snap.place == null ? null : Number(snap.place), time_text: (snap.time_text as string) ?? null, event_date: (snap.event_date as string) ?? null,
      } : null,
      comment_count: c ? c.comments : comments?.rows.filter((x) => x.post_id === r.id).length ?? 0,
      reactions: c ? (c.reactions ? { like: c.reactions } : null) : byKind,
      my_reaction: myReact ? REACTION_IN[myReact] ?? null : null,
      reason: null,
    };
  });
}

export async function listFeed(scope: "following" | "everyone", before?: string | null): Promise<Loaded<FeedPost>> {
  const sb = await supabaseServer();
  if (scope === "following") {
    const r = await loadRows<PostRow & { comments: number; reactions: number; my_reaction: string | null; hidden: boolean }>(
      sb.rpc("my_feed", { p_before: before ?? null, p_limit: FEED_PAGE }));
    const counts = new Map(r.rows.map((x) => [x.id, { comments: Number(x.comments ?? 0), reactions: Number(x.reactions ?? 0), mine: x.my_reaction }]));
    // my_feed gives totals only; read the reactions themselves so each word shows its own count.
    const posts = await enrich(r.rows.filter((x) => !x.hidden));
    for (const p of posts) p.comment_count = counts.get(p.id)?.comments ?? p.comment_count;
    return { state: r.state, rows: await withLinks(posts) };
  }
  // Everyone: every post the member may see (row security applies the audience, blocks and hidden rules).
  let q = sb.from("posts").select(POST_COLS).is("hidden_at", null).order("created_at", { ascending: false }).limit(FEED_PAGE);
  if (before) q = q.lt("created_at", before);
  const r = await loadRows<PostRow>(q);
  return { state: r.state, rows: await withLinks(await enrich(r.rows)) };
}

export async function getPost(id: string): Promise<Loaded<FeedPost>> {
  const sb = await supabaseServer();
  const r = await loadRows<PostRow>(sb.from("posts").select(POST_COLS).eq("id", id).is("hidden_at", null).limit(1));
  return { state: r.state, rows: await withLinks(await enrich(r.rows)) };
}

export async function listComments(postId: string, limit = 20): Promise<Loaded<Comment>> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const r = await loadRows<{ id: string; author: string; body: string; created_at: string }>(
    sb.from("post_comments").select("id,author,body,created_at").eq("post_id", postId).is("hidden_at", null).order("created_at").limit(limit));
  const people = await cards(r.rows.map((c) => c.author));
  return { state: r.state, rows: r.rows.map((c) => ({ id: c.id, author_id: c.author, author_name: people.get(c.author)?.name ?? "Member",
    author_member_no: people.get(c.author)?.member_no ?? null, body: c.body, created_at: c.created_at, mine: c.author === auth.user?.id })) };
}

// Backend notification kinds -> the words the list shows (lib/social-core NOTIF_KINDS).
const NOTIF_KIND: Record<string, string> = { new_follower: "follow", new_comment: "comment", mentioned: "mention", new_reaction: "reaction",
  urgent_report: "safety", claim_approved: "role_claim" };
export async function listNotifications(limit = 60): Promise<Loaded<Notification>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; kind: string; actor: string | null; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null }>(
    sb.from("notifications").select("id,kind,actor,title,body,link,created_at,read_at").order("created_at", { ascending: false }).limit(limit));
  const people = await cards(r.rows.map((n) => n.actor ?? ""));
  return {
    state: r.state,
    rows: r.rows.map((n) => ({
      id: n.id, kind: NOTIF_KIND[n.kind] ?? n.kind, actor_name: n.actor ? people.get(n.actor)?.name ?? null : null,
      actor_member_no: n.actor ? people.get(n.actor)?.member_no ?? null : null,
      body: n.body ? `${n.title}: ${n.body}` : n.title, link: n.link ? n.link.replace(/^\/posts\//, "/feed/") : null,
      created_at: n.created_at, read_at: n.read_at,
    })),
  };
}

// A result the member can see, to share in a post (results row security decides).
export async function getResultCard(id: string): Promise<ResultCard | null> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; horse_name: string | null; place: number | null; time_text: string | null;
    events: { name: string; starts_on: string | null } | null; classes: { name: string } | null }>(
    sb.from("results").select("id,horse_name,place,time_text,events(name,starts_on),classes(name)").eq("id", id).limit(1));
  const x = r.rows[0];
  if (!x) return null;
  return { id: x.id, horse_name: x.horse_name, event_name: x.events?.name ?? "", class_name: x.classes?.name ?? null, place: x.place,
    time_text: x.time_text, event_date: x.events?.starts_on ?? null };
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

async function run<T>(q: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>, limitMsg?: string): Promise<Done<T>> {
  try {
    const { data, error } = await q;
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

export async function createPost(p: { id: string; body: string; media: MediaItem[]; audience: Audience; horse: string | null; profile: string | null; event: string | null; result: string | null }): Promise<Done<string>> {
  const sb = await supabaseServer();
  const result = p.result ? await getResultCard(p.result) : null;
  const share = result ? { share_kind: "result", share_ref: result.id, share_snapshot: result }
    : { share_kind: null, share_ref: null, share_snapshot: null };
  const made = await run<{ id: string }>(sb.from("posts").insert({
    body: p.body || null, media: p.media.map((m) => m.path), audience: p.audience === "followers" ? "followers" : p.audience === "private" ? "only_me" : "everyone",
    share_kind: share.share_kind, share_ref: share.share_ref, share_snapshot: share.share_snapshot,
  }).select("id").single(), "You've posted a lot today. You can post again tomorrow.");
  if (!made.ok) return made;
  const tags = [
    ...(p.horse ? [{ post_id: made.data.id, tag_kind: "animal", tag_id: p.horse }] : []),
    ...(p.profile ? [{ post_id: made.data.id, tag_kind: "profile", tag_id: p.profile }] : []),
    ...(p.event ? [{ post_id: made.data.id, tag_kind: "event", tag_id: p.event }] : []),
  ];
  if (tags.length) await sb.from("post_tags").insert(tags); // a tag that isn't allowed is left off; the post stays
  return { ok: true, data: made.data.id };
}
export async function deletePost(id: string): Promise<Done> {
  const sb = await supabaseServer();
  return run(sb.from("posts").delete().eq("id", id));
}
export async function addComment(postId: string, body: string): Promise<Done<string>> {
  const sb = await supabaseServer();
  const r = await run<{ id: string }>(sb.from("post_comments").insert({ post_id: postId, body }).select("id").single(), "You've commented a lot today. Try again tomorrow.");
  return r.ok ? { ok: true, data: r.data.id } : r;
}
export async function deleteComment(id: string): Promise<Done> {
  const sb = await supabaseServer();
  return run(sb.from("post_comments").delete().eq("id", id));
}
// One reaction per member per post: take the old one away, then add the new one (null = just take it away).
export async function reactToPost(postId: string, reaction: Reaction | null): Promise<Done> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: FAILED };
  const off = await run<null>(sb.from("post_reactions").delete().eq("post_id", postId).eq("user_id", auth.user.id));
  if (!off.ok || !reaction) return off;
  return run(sb.from("post_reactions").insert({ post_id: postId, kind: REACTION_OUT[reaction] }));
}
export async function readAllNotifications(): Promise<Done> {
  const sb = await supabaseServer();
  return run<null>(sb.rpc("notifications_mark_read", { p_ids: null }));
}
