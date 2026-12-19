import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { isUuid } from "../domain/social-core";
import { creatorBits, type CreatorBits } from "../creator/creator-data";
import { keepBits, type KeepBits } from "../keep/keep-data";

// S15 rich posts (change file 20261219111400): polls, quote reposts, collabs, pins, drafts, archive, delete/restore.
export type Poll = { question: string; options: string[]; multi: boolean; closes_at: string | null; results: { option_index: number; votes: number; mine: boolean }[] };
export type Actor = { page_id: string; page_name: string; page_slug: string | null; verified: boolean };
export type Rich = { poll?: Poll; quote?: { id: string; body: string | null }; coauthors: string[]; pinned: boolean; status?: string; actor?: Actor; creator?: CreatorBits; keep?: KeepBits };
export type Mine = { id: string; body: string | null; status: string; deleted_at: string | null; created_at: string };
export type Invite = { post_id: string; body: string | null };
export type RichDone = { ok: true } | { ok: false; error: string };
const say = (m: string) => (/HG_PIN_LIMIT/.test(m) ? "Unpin a post first." : /HG_TOO_LATE/.test(m) ? "This post is past its restore window." : /HG_VOTED/.test(m) ? "You already voted." : /HG_OFF/.test(m) ? "That's switched off right now." : "That didn't save. Try again.");

export async function richFor(ids: string[]): Promise<Map<string, Rich>> {
  const out = new Map<string, Rich>();
  if (!ids.length) return out;
  const sb = await supabaseServer();
  const [polls, posts, authors, actors, bits, keep] = await Promise.all([
    loadRows<Omit<Poll, "results"> & { post_id: string }>(sb.from("polls").select("post_id,question,options,multi,closes_at").in("post_id", ids)),
    loadRows<{ id: string; pinned_at: string | null; quote_of: string | null; status: string }>(sb.from("posts").select("id,pinned_at,quote_of,status").in("id", ids)),
    loadRows<{ post_id: string; user_id: string }>(sb.from("post_authors").select("post_id,user_id").in("post_id", ids).eq("status", "accepted")),
    loadRows<Actor & { post_id: string }>(sb.rpc("post_actors", { p_posts: ids })),
    creatorBits(ids),
    keepBits(ids),
  ]);
  const quoteIds = posts.rows.map((p) => p.quote_of).filter((q): q is string => !!q);
  const quotes = quoteIds.length ? await loadRows<{ id: string; body: string | null }>(sb.from("posts").select("id,body").in("id", quoteIds)) : { rows: [] };
  const uniq = [...new Set(authors.rows.map((a) => a.user_id))];
  const cards = await Promise.all(uniq.map((u) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("member_card", { p_user: u }))));
  const names = { rows: cards.flatMap((c) => c.rows) };
  for (const p of posts.rows) {
    const q = p.quote_of ? quotes.rows.find((x) => x.id === p.quote_of) : undefined;
    out.set(p.id, {
      pinned: !!p.pinned_at, status: p.status, creator: bits.get(p.id), keep: keep.get(p.id), actor: actors.rows.find((a) => a.post_id === p.id), quote: q ?? (p.quote_of ? { id: p.quote_of, body: null } : undefined),
      coauthors: authors.rows.filter((a) => a.post_id === p.id).map((a) => names.rows.find((n) => n.user_id === a.user_id)?.display_name ?? "A member"),
    });
  }
  for (const pl of polls.rows) {
    const res = await loadRows<Poll["results"][number]>(sb.rpc("poll_results", { p_post: pl.post_id }));
    const r = out.get(pl.post_id) ?? { coauthors: [], pinned: false };
    r.poll = { question: pl.question, options: pl.options, multi: pl.multi, closes_at: pl.closes_at, results: res.rows };
    out.set(pl.post_id, r);
  }
  return out;
}

// After a post is made: its poll, quote, draft state and alt text (from the composer form).
export async function applyRich(postId: string, form: FormData): Promise<RichDone> {
  const sb = await supabaseServer();
  const patch: Record<string, string> = {};
  const quote = String(form.get("quote_of") ?? "");
  if (isUuid(quote)) patch.quote_of = quote;
  const alt = String(form.get("alt_text") ?? "").trim();
  if (alt) patch.alt_text = alt;
  if (Object.keys(patch).length) {
    const { error } = await sb.from("posts").update(patch).eq("id", postId);
    if (error) return { ok: false, error: say(error.message ?? "") };
  }
  const question = String(form.get("poll_question") ?? "").trim();
  const options = String(form.get("poll_options") ?? "").split("\n").map((o) => o.trim()).filter(Boolean);
  if (question && options.length >= 2) {
    const { error } = await sb.from("polls").insert({ post_id: postId, question, options, multi: form.get("poll_multi") === "1" });
    if (error) return { ok: false, error: "The post went up, but the poll didn't save." };
  }
  return { ok: true };
}

async function patchPost(id: string, patch: Record<string, string | null>): Promise<RichDone> {
  const sb = await supabaseServer();
  const { error } = await sb.from("posts").update(patch).eq("id", id);
  return error ? { ok: false, error: say(error.message ?? "") } : { ok: true };
}
export const setPinned = (id: string, on: boolean) => patchPost(id, { pinned_at: on ? new Date().toISOString() : null });
export const setStatus = (id: string, status: "draft" | "live" | "archived") => patchPost(id, { status });
export const setDeleted = (id: string, on: boolean) => patchPost(id, { deleted_at: on ? new Date().toISOString() : null });

export async function vote(postId: string, option: number, on: boolean): Promise<RichDone> {
  const sb = await supabaseServer();
  const { error } = on ? await sb.from("poll_votes").insert({ post_id: postId, option_index: option })
    : await sb.from("poll_votes").delete().eq("post_id", postId).eq("option_index", option);
  return error ? { ok: false, error: say(error.message ?? "") } : { ok: true };
}
export async function inviteCoauthor(postId: string, userId: string): Promise<RichDone> {
  const sb = await supabaseServer();
  const { error } = await sb.from("post_authors").insert({ post_id: postId, user_id: userId });
  return error ? { ok: false, error: say(error.message ?? "") } : { ok: true };
}
export async function answerInvite(postId: string, me: string, yes: boolean): Promise<RichDone> {
  const sb = await supabaseServer();
  const { error } = await sb.from("post_authors").update({ status: yes ? "accepted" : "declined" }).eq("post_id", postId).eq("user_id", me);
  return error ? { ok: false, error: say(error.message ?? "") } : { ok: true };
}

export async function myManaged(me: string, limit: number): Promise<Loaded<Mine>> {
  const sb = await supabaseServer();
  return loadRows<Mine>(sb.from("posts").select("id,body,status,deleted_at,created_at").eq("author", me).or("status.neq.live,deleted_at.not.is.null").order("created_at", { ascending: false }).limit(limit));
}
export async function myInvites(me: string): Promise<Loaded<Invite>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ post_id: string; posts: { body: string | null } | null }>(sb.from("post_authors").select("post_id,posts(body)").eq("user_id", me).eq("status", "pending"));
  return { ...r, rows: r.rows.map((x) => ({ post_id: x.post_id, body: x.posts?.body ?? null })) };
}
