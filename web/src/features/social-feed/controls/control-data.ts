import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { loadRows, type Loaded } from "@core/data/safe";
import { fail, type Done } from "../feed/social-data";
import { DAY_MS } from "../config/caps";
import { memberHandles } from "../people/handles";

// Corral W33 (S18): feed controls. Every table here is the member's own (row security: owner only).
export type Person = { id: string; name: string; handle: string | null; until?: string };
export type TopicPref = { topic: string; pref: "more" | "less"; expires_at: string | null };
export type Watched = { video_id: string; last_at: string; seconds: number; finished: boolean };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

async function run(fn: (sb: Sb) => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    return error ? fail(error) : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}
async function people(rows: { target: string; until?: string }[]): Promise<Person[]> {
  const sb = await supabaseServer();
  const ids = rows.map((r) => r.target);
  const [cards, h] = await Promise.all([
    Promise.all(ids.map((u) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("member_card", { p_user: u })))),
    memberHandles(ids),
  ]);
  const n = new Map(cards.flatMap((c) => c.rows.map((x) => [x.user_id, x.display_name] as const)));
  return rows.map((r) => ({ id: r.target, name: n.get(r.target) ?? "Member", handle: h.get(r.target) ?? null, ...(r.until ? { until: r.until } : {}) }));
}

export const notInterested = (post: string) => run((sb) => sb.from("not_interested").upsert({ post_id: post }, { onConflict: "owner,post_id" }));
export const clearNotInterested = () => run((sb) => sb.from("not_interested").delete().gte("set_at", "epoch"));
export const snooze = (target: string) => run((sb) => sb.from("snoozes").upsert({ target }, { onConflict: "owner,target" }));
export const unsnooze = (target: string) => run((sb) => sb.from("snoozes").delete().eq("target", target));
export const restrict = (target: string) => run((sb) => sb.from("restricts").upsert({ target }, { onConflict: "owner,target" }));
export const unrestrict = (target: string) => run((sb) => sb.from("restricts").delete().eq("target", target));
export const setTopic = (topic: string, pref: "more" | "less", days: number | null) =>
  run((sb) => sb.from("topic_prefs").upsert({ topic, pref, expires_at: days ? new Date(Date.now() + days * DAY_MS).toISOString() : null }, { onConflict: "owner,topic" }));
export const dropTopic = (topic: string) => run((sb) => sb.from("topic_prefs").delete().eq("topic", topic));
export async function setPinnedFeeds(keys: string[]): Promise<Done> {
  const off = await run((sb) => sb.from("pinned_feeds").delete().gte("position", 1));
  if (!off.ok || !keys.length) return off;
  return run((sb) => sb.from("pinned_feeds").insert(keys.map((feed_key, i) => ({ feed_key, position: i + 1 }))));
}
export const clearHistory = () => run((sb) => sb.rpc("clear_watch_history"));

export async function myControls(): Promise<{ snoozed: Person[]; restricted: Person[]; topics: TopicPref[]; pinned: string[]; hidden: number; watched: Loaded<Watched> }> {
  const sb = await supabaseServer();
  const [s, r, t, p, n, w] = await Promise.all([
    loadRows<{ target: string; until: string }>(sb.from("snoozes").select("target, until").gt("until", new Date().toISOString())),
    loadRows<{ target: string }>(sb.from("restricts").select("target")),
    loadRows<TopicPref>(sb.from("topic_prefs").select("topic, pref, expires_at").order("topic")),
    loadRows<{ feed_key: string }>(sb.from("pinned_feeds").select("feed_key").order("position")),
    loadRows<{ post_id: string }>(sb.from("not_interested").select("post_id")),
    loadRows<Watched>(sb.rpc("my_watch_history", { p_limit: 50 })),
  ]);
  return { snoozed: await people(s.rows), restricted: await people(r.rows), topics: t.rows, pinned: p.rows.map((x) => x.feed_key), hidden: n.rows.length, watched: w };
}
export async function myPinnedFeeds(): Promise<string[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ feed_key: string }>(sb.from("pinned_feeds").select("feed_key").order("position"));
  return r.rows.map((x) => x.feed_key);
}
// Day choices for topic picks come from the Admin's json setting; none offered if the row is missing.
export async function topicDayChoices(): Promise<number[]> {
  const svc = supabaseService();
  if (!svc) return [];
  const { data } = await svc.from("system_settings").select("value").eq("key", "social_topic_pref_days").maybeSingle();
  const v = (data as { value?: unknown } | null)?.value;
  return Array.isArray(v) ? v.filter((d): d is number => Number.isInteger(d) && d > 0) : [];
}
