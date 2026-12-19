import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { getPost, type FeedPost } from "../feed/social-data";
import { memberHandles } from "../people/handles";

// Recent searches repeat; read a few extra rows so the list still fills after repeats are folded.
const REPEAT_ROOM = 3;
// Corral W35: post search, popular posts and my recent searches. Every read runs as the member.
export type Hit = { id: string; author: string; author_name: string; author_handle: string | null; snippet: string; created_at: string };

export async function searchPosts(q: string, limit: number, before?: string | null): Promise<Loaded<Hit>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Hit, "author_handle">>(sb.rpc("social_search_posts", { p_q: q, p_limit: limit, p_before: before ?? null }));
  const h = await memberHandles(r.rows.map((x) => x.author));
  return { ...r, rows: r.rows.map((x) => ({ ...x, author_handle: h.get(x.author) ?? null })) };
}
export async function popularPosts(days: number, limit: number): Promise<FeedPost[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; score: number }>(sb.rpc("social_popular", { p_days: days, p_limit: limit }));
  const posts = await Promise.all(r.rows.map((x) => getPost(x.id)));
  return posts.flatMap((p) => p.rows.slice(0, 1));
}
export async function recentSearches(limit: number): Promise<string[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ q: string }>(sb.from("post_searches").select("q").order("searched_at", { ascending: false }).limit(limit * REPEAT_ROOM));
  return [...new Set(r.rows.map((x) => x.q))].slice(0, limit);
}
export async function saveSearch(q: string): Promise<void> {
  try { const sb = await supabaseServer(); await sb.from("post_searches").insert({ q }); } catch { /* a search that can't be remembered still runs */ }
}
export async function clearSearches(): Promise<void> {
  const sb = await supabaseServer();
  await sb.from("post_searches").delete().gte("searched_at", "epoch");
}

// For the AI: posts the asking member may see that match, each with a link, so answers point at real posts.
export async function postsForAnswer(q: string, limit: number): Promise<{ title: string; snippet: string; href: string; when: string }[]> {
  const r = await searchPosts(q, limit);
  return r.rows.map((x) => ({ title: `Post by ${x.author_name}`, snippet: x.snippet.replaceAll("<<", "").replaceAll(">>", ""), href: `/feed/${x.id}`, when: x.created_at }));
}
