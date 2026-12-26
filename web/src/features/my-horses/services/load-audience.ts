import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { addDays } from "@/lib/care-dates";

export type Follower = { user_id: string; name: string; member_no: number | null; followed_at: string };

/** Who follows this horse, and how often other members opened its page lately. Only for people who manage it. */
export async function loadAudience(animalId: string, today: string, days: number): Promise<{ followers: Follower[]; opens: number; failed: boolean }> {
  const sb = await supabaseServer();
  const [followers, views] = await Promise.all([
    loadRows<Follower>(sb.rpc("horse_followers", { p_animal: animalId })),
    loadRows<{ opens: number }>(sb.from("horse_views").select("opens").eq("animal_id", animalId).gt("day", addDays(today, -days))),
  ]);
  return { followers: followers.rows, opens: views.rows.reduce((n, v) => n + v.opens, 0), failed: followers.state === "error" || views.state === "error" };
}
