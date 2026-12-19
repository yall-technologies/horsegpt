import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import { isId } from "../domain/connect-data-shared";

export async function revokeFeed(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.rpc("calendar_feed_revoke", { p_id: id });
  if (error) return savedError(error, "revokeFeed");
  return { ok: true, id };
}
