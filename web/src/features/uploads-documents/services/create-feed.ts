import "server-only";
import { db, savedError } from "@core/data/db";

/** Makes a new private calendar link. The token is shown once; only its fingerprint is stored. */
export async function createFeed(label: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.rpc("calendar_feed_create", { p_label: label || null });
  if (error && /HG_FEED_LIMIT/.test(error.message ?? "")) return { ok: false, error: "You have as many calendar links as you can keep. Turn one off first." };
  if (error || typeof data !== "string") return savedError(error, "createFeed");
  return { ok: true, token: data };
}
