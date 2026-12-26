import "server-only";
import { db } from "@core/data/db";

/** What holds the member's own ad back, if anything: a parent's answer, or reports being looked at. */
export async function adOwnState(listingId: string): Promise<{ parent_ok: string | null; hidden_at: string | null }> {
  const { sb } = await db();
  const { data } = await sb.from("listings").select("parent_ok, hidden_at").eq("id", listingId).maybeSingle();
  return (data ?? { parent_ok: null, hidden_at: null }) as { parent_ok: string | null; hidden_at: string | null };
}
