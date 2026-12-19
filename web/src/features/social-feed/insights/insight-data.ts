import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { DAY_MS, ISO_DAY } from "../config/caps";

// Corral W39 (S23): views are counted once per viewer per day; insight reads come from the nightly roll-ups.
export type PostInsight = { post_id: string; body: string; created_at: string; views: number; reactions: number; comments: number; reposts: number };
export type PageDay = { day: string; views: number; new_followers: number; followers: number; posts: number };

async function quiet(fn: (sb: Awaited<ReturnType<typeof supabaseServer>>) => PromiseLike<unknown>) {
  try { await fn(await supabaseServer()); } catch { /* a view that can't be counted never blocks the page */ }
}
export const countPostView = (post: string) => quiet((sb) => sb.from("post_views").upsert({ post_id: post }, { onConflict: "post_id,viewer,day", ignoreDuplicates: true }));
export const countPageView = (page: string) => quiet((sb) => sb.from("page_views").upsert({ profile_id: page }, { onConflict: "profile_id,viewer,day", ignoreDuplicates: true }));

export async function myPostInsights(days: number): Promise<Loaded<PostInsight>> {
  const sb = await supabaseServer();
  return loadRows<PostInsight>(sb.rpc("my_post_insights", { p_days: days }));
}
export async function pageInsights(page: string, days: number): Promise<Loaded<PageDay>> {
  const sb = await supabaseServer();
  const since = new Date(Date.now() - days * DAY_MS).toISOString().slice(0, ISO_DAY);
  return loadRows<PageDay>(sb.from("page_daily_stats").select("day, views, new_followers, followers, posts").eq("profile_id", page).gte("day", since).order("day", { ascending: false }));
}
