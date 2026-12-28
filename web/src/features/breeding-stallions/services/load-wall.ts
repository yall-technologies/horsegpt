import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { toCards } from "@/lib/data/social";
import type { PostRow } from "@/lib/social-card";
import type { WallPost } from "../domain/offspring-types";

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
