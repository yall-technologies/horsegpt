import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

export type ClaimNews = { id: string; title: string; link: string | null };

/** The member's newest approved claim, from the notice they already got. */
export async function readClaimNews(): Promise<Loaded<ClaimNews>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<ClaimNews>(sb.from("notifications").select("id, title, link").eq("user_id", userId).eq("kind", "claim_approved")
    .order("created_at", { ascending: false }).limit(1));
}
