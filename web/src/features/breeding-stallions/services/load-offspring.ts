import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { toCards } from "@/lib/data/social";
import type { FeedPost, PostRow } from "@/lib/social-card";

export type Offspring = {
  animal_id: string; name: string; unnamed: boolean; sex: string | null; color: string | null; foal_year: number | null; dam: string | null; sire: string | null; photo: string | null; for_sale: boolean;
  how: "tied" | "named"; state: "shown" | "hidden" | "suggested"; programs: string[];
};
export type WallPost = { post: FeedPost; state: "shown" | "waiting" | "hidden"; foal: { id: string; name: string } | null };
export type FoalIn = { id: string; name: string; in: boolean };
export type OffspringDeadline = { stallion_id: string; stallion: string; program_id: string; program: string; label: string; due_on: string; fee_cents: number | null; applies_year: number | null; foals: FoalIn[] };
export type NearEvent = { event_id: string; slug: string; name: string; starts_on: string; city: string | null; state: string | null; foals: string[]; miles: number | null };
export type TagRule = "anyone" | "approve" | "nobody";

/** A stallion's or mare's offspring. Whoever keeps the page also gets hidden ones and horses that only name this parent. */
export async function loadOffspring(parentId: string): Promise<Loaded<Offspring>> {
  const sb = await supabaseServer();
  return loadRows<Offspring>(sb.rpc("offspring_list", { p_parent: parentId }));
}
/** Posts that tag the parent or an offspring, newest first. `held` gives the keeper what is waiting or hidden. */
export async function loadWall(parentId: string, a: { before?: string | null; limit: number; held?: boolean }): Promise<Loaded<WallPost>> {
  const sb = await supabaseServer();
  type Row = PostRow & { wall_state: WallPost["state"]; wall_foal: string | null; wall_foal_name: string | null };
  const raw = await loadRows<Row>(sb.rpc("offspring_wall", { p_parent: parentId, p_before: a.before ?? null, p_limit: a.limit, p_held: a.held ?? false }));
  const cards = await toCards(raw);
  const wall = new Map(raw.rows.map((r) => [r.id, r]));
  return { ...cards, rows: cards.rows.flatMap((post) => {
    const r = wall.get(post.id);
    return r ? [{ post, state: r.wall_state, foal: r.wall_foal ? { id: r.wall_foal, name: r.wall_foal_name ?? "a foal" } : null }] : [];
  }) };
}
export async function keepsOffspring(parentId: string): Promise<boolean> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("offspring_keeper", { p_parent: parentId });
  return data === true;
}
/** Incentive deadlines for the offspring of the stallions I work for. */
export async function loadOffspringDeadlines(parentId?: string): Promise<Loaded<OffspringDeadline>> {
  const sb = await supabaseServer();
  return loadRows<OffspringDeadline>(sb.rpc("offspring_deadlines", { p_parent: parentId ?? null }));
}
export async function loadOffspringEvents(parentId: string): Promise<Loaded<NearEvent>> {
  const sb = await supabaseServer();
  return loadRows<NearEvent>(sb.rpc("offspring_events", { p_parent: parentId }));
}
