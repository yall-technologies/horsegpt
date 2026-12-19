import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { fail, type Done } from "../feed/social-data";

// Corral W34 (S19): tag pages, hubs, follows and trending tags.
export type Hub = { id: string; slug: string; name: string; about: string | null; tags: string[]; following: boolean };
export type Trend = { id: string; tag: string; posts: number };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

async function run(fn: (sb: Sb) => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    return error ? fail(error) : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}

export async function tagByName(tag: string): Promise<{ id: string; following: boolean } | null> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; tag_follows: { owner: string }[] }>(sb.from("hashtags").select("id, tag_follows(owner)").eq("tag", tag).limit(1));
  const t = r.rows[0];
  return t ? { id: t.id, following: t.tag_follows.length > 0 } : null;
}
export async function trending(days: number, limit: number): Promise<Loaded<Trend>> {
  const sb = await supabaseServer();
  return loadRows<Trend>(sb.rpc("tag_trending", { p_days: days, p_limit: limit }));
}
export async function myTags(): Promise<string[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ hashtags: { tag: string } | null }>(sb.from("tag_follows").select("hashtags(tag)"));
  return r.rows.flatMap((x) => (x.hashtags ? [x.hashtags.tag] : []));
}
export async function listHubs(): Promise<Loaded<Hub>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Hub, "following"> & { hub_follows: { owner: string }[] }>(
    sb.from("hubs").select("id, slug, name, about, tags, hub_follows(owner)").eq("active", true).order("sort"));
  return { ...r, rows: r.rows.map(({ hub_follows, ...h }) => ({ ...h, following: hub_follows.length > 0 })) };
}
export async function hubBySlug(slug: string): Promise<Hub | null> {
  return (await listHubs()).rows.find((h) => h.slug === slug) ?? null;
}
export const followTag = (id: string, on: boolean) =>
  run((sb) => (on ? sb.from("tag_follows").insert({ hashtag_id: id }) : sb.from("tag_follows").delete().eq("hashtag_id", id)));
export const followHub = (id: string, on: boolean) =>
  run((sb) => (on ? sb.from("hub_follows").insert({ hub_id: id }) : sb.from("hub_follows").delete().eq("hub_id", id)));
