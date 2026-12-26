import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type FollowNow = { following: boolean; followers: number };

export async function followNow(animalId: string, me: string): Promise<FollowNow> {
  const sb = await supabaseServer();
  const base = () => sb.from("follows").select("id", { count: "exact", head: true }).eq("target_kind", "animal").eq("target_id", animalId);
  const [all, mine] = await Promise.all([base(), base().eq("follower", me)]);
  return { following: (mine.count ?? 0) > 0, followers: all.count ?? 0 };
}
