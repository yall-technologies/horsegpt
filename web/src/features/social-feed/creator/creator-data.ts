import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Done } from "../feed/social-data";
import { CAP_NAME, CAP_REF, CAP_WORD } from "../config/caps";

// Corral W40 (S24, change file 20261219112400): Fan Club, fans-only posts, hype, partnership labels,
// Marketplace links and gifts. Money never lives here: prices are Billing price refs, gifts hold the checkout id.
export type Tier = { id: string; owner: string; name: string; perks: string | null; price_ref: string | null; active: boolean };
export type CreatorSettings = { gifts_on: boolean; fan_club_on: boolean };
export type Gift = { id: string; giver: string; creator: string; post_id: string | null; note: string | null; created_at: string };
export type CreatorBits = { sponsor_name: string | null; sponsor_page: string | null; hypes: number; i_hyped: boolean; hype_on: boolean; gifts_open: boolean; fans_only: boolean; links: { ref: string; label: string }[] };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Err = { code?: string; message?: string } | null;

const SAY: [RegExp, string][] = [
  [/HG_PAID/, "This level is paid. Join it through checkout."],
  [/HG_OWN_CLUB/, "That's your own Fan Club."],
  [/HG_OWN_POST/, "You can't hype your own post."],
  [/HG_HYPE_LIMIT/, "You've used your free hypes this week. More come back as the week rolls on."],
  [/HG_NO_TIERS/, "Set up a Fan Club level first, then post for fans."],
  [/HG_OWN_GIFT/, "You can't send yourself a gift."],
  [/HG_OFF/, "That's switched off right now."],
  [/duplicate key/, "That's already done."],
];
export const sayError = (e: Err) => SAY.find(([re]) => re.test(e?.message ?? ""))?.[1] ?? "That didn't save. Try again.";

async function run(fn: (sb: Sb) => PromiseLike<{ error: Err }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    return error ? { ok: false, error: sayError(error) } : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}

export async function tiersOf(owner: string): Promise<Loaded<Tier>> {
  const sb = await supabaseServer();
  return loadRows<Tier>(sb.from("fan_club_tiers").select("id,owner,name,perks,price_ref,active").eq("owner", owner).order("created_at"));
}
export async function myClubs(): Promise<Set<string>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ tier_id: string }>(sb.from("fan_members").select("tier_id"));
  return new Set(r.rows.map((x) => x.tier_id));
}
export async function myFanCounts(): Promise<Map<string, number>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ tier_id: string; fans: number }>(sb.rpc("my_fan_counts"));
  return new Map(r.rows.map((x) => [x.tier_id, x.fans]));
}
export async function mySettings(): Promise<CreatorSettings> {
  const sb = await supabaseServer();
  const r = await loadRows<CreatorSettings>(sb.from("creator_settings").select("gifts_on,fan_club_on"));
  return r.rows[0] ?? { gifts_on: true, fan_club_on: true };
}
export async function giftsReceived(me: string): Promise<Loaded<Gift>> {
  const sb = await supabaseServer();
  return loadRows<Gift>(sb.from("creator_gifts").select("id,giver,creator,post_id,note,created_at").eq("creator", me).order("created_at", { ascending: false }));
}
export async function hypesLeft(): Promise<number | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_hypes_left");
  return error ? null : Number(data);
}
export async function creatorBits(ids: string[]): Promise<Map<string, CreatorBits>> {
  if (!ids.length) return new Map();
  const sb = await supabaseServer();
  const r = await loadRows<CreatorBits & { post_id: string }>(sb.rpc("post_creator_bits", { p_posts: ids }));
  return new Map(r.rows.map(({ post_id, ...b }) => [post_id, b]));
}
export async function giftTarget(post: string): Promise<{ author: string; body: string | null } | null> {
  const sb = await supabaseServer();
  const r = await loadRows<{ author: string; body: string | null }>(sb.from("posts").select("author,body").eq("id", post).limit(1));
  return r.rows[0] ?? null;
}

export const saveTier = (t: { name: string; perks: string | null; price_ref: string | null }) => run((sb) => sb.from("fan_club_tiers").insert(t));
export const setTierActive = (id: string, active: boolean) => run((sb) => sb.from("fan_club_tiers").update({ active }).eq("id", id));
export const joinTier = (tier: string) => run((sb) => sb.from("fan_members").insert({ tier_id: tier }));
export const leaveTier = (tier: string, me: string) => run((sb) => sb.from("fan_members").delete().eq("tier_id", tier).eq("member", me));
export const saveSettings = (s: CreatorSettings) => run((sb) => sb.from("creator_settings").upsert({ gifts_on: s.gifts_on, fan_club_on: s.fan_club_on, updated_at: new Date().toISOString() }, { onConflict: "owner" }));
export const hype = (post: string) => run((sb) => sb.from("hype_events").insert({ post_id: post }));
export const saveLabel = (post: string, sponsor: string) => run((sb) => sb.from("partnership_labels").upsert({ post_id: post, sponsor_name: sponsor }, { onConflict: "post_id" }));
export const addLink = (post: string, ref: string, label: string) => run((sb) => sb.from("post_affiliate_links").insert({ post_id: post, listing_ref: ref, label }));

// Written by the server only, after Billing says the checkout is paid (the session id is unique, so twice is safe).
export async function recordGift(g: { giver: string; creator: string; post_id: string | null; billing_ref: string; note: string | null }): Promise<Done> {
  const sv = supabaseService();
  if (!sv) return { ok: false, error: "Payments aren't fully set up yet." };
  const { error } = await sv.from("creator_gifts").upsert(g, { onConflict: "billing_ref", ignoreDuplicates: true });
  return error ? { ok: false, error: sayError(error) } : { ok: true, data: null };
}

// After a post is made: its paid partnership label and Marketplace link from the composer.
export async function applyCreator(post: string, c: { sponsor: string | null; listing: string | null; label: string | null }): Promise<Done> {
  if (c.sponsor) {
    const r = await saveLabel(post, c.sponsor.slice(0, CAP_NAME));
    if (!r.ok) return { ok: false, error: `The post went up, but the partnership label didn't save. ${r.error}` };
  }
  if (c.listing) {
    const r = await addLink(post, c.listing.slice(0, CAP_REF), (c.label ?? "See it in the Marketplace").slice(0, CAP_WORD));
    if (!r.ok) return { ok: false, error: `The post went up, but the Marketplace link didn't save. ${r.error}` };
  }
  return { ok: true, data: null };
}
