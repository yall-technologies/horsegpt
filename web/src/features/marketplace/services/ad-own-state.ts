import "server-only";
import { db } from "@core/data/db";

type OwnState = { parent_ok: string | null; hidden_at: string | null; held_at: string | null };

/** What holds the member's own ad back, if anything: a parent's answer, reports being looked at, or staff who took it down. */
export async function adOwnState(listingId: string): Promise<OwnState> {
  const { sb } = await db();
  const { data } = await sb.from("listings").select("parent_ok, hidden_at, held_at").eq("id", listingId).maybeSingle();
  return (data ?? { parent_ok: null, hidden_at: null, held_at: null }) as OwnState;
}
