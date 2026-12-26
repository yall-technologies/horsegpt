import "server-only";
import { db, loaded, savedError, type Saved } from "@core/data/db";

// Kudos and comments on a ride. The database decides who may read and write; comments carry only a user id,
// so names come from safe_name (young riders show strangers only initials).

export type RideComment = { id: string; userId: string; mine: boolean; name: string; body: string; at_ms: number | null; created_at: string; canDelete: boolean };
export type RideTalk = { kudos: number; iGave: boolean; comments: RideComment[]; failed: boolean };
const MOST = 200;

export async function rideTalk(logId: string, myRide: boolean): Promise<RideTalk> {
  const { sb, userId } = await db();
  const none = { kudos: 0, iGave: false, comments: [] };
  if (!userId) return { ...none, failed: false };
  const [k, c] = await Promise.all([
    sb.from("ride_kudos").select("user_id").eq("log_id", logId).limit(MOST * 2),
    sb.from("ride_comments").select("id,user_id,at_ms,body,created_at").eq("log_id", logId).order("created_at", { ascending: false }).limit(MOST),
  ]);
  const kudos = loaded((k.data ?? []) as { user_id: string }[], k.error, "ride_kudos");
  const comments = loaded((c.data ?? []) as { id: string; user_id: string; at_ms: number | string | null; body: string; created_at: string }[], c.error, "ride_comments");
  const ids = [...new Set(comments.rows.map((r) => r.user_id))];
  const names = new Map(await Promise.all(ids.map(async (id) => [id, ((await sb.rpc("safe_name", { p_user: id })).data as string | null) || "A member"] as const)));
  return {
    failed: kudos.failed || comments.failed,
    kudos: kudos.rows.length,
    iGave: kudos.rows.some((r) => r.user_id === userId),
    // Newest last: read the newest ones, then turn them round.
    comments: comments.rows.reverse().map((r) => ({
      id: r.id, userId: r.user_id, mine: r.user_id === userId, name: r.user_id === userId ? "You" : names.get(r.user_id) ?? "A member", body: r.body,
      at_ms: r.at_ms === null ? null : Number(r.at_ms), created_at: r.created_at, canDelete: myRide || r.user_id === userId,
    })),
  };
}

export async function setKudos(logId: string, on: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = on
    ? await sb.from("ride_kudos").insert({ log_id: logId, user_id: userId })
    : await sb.from("ride_kudos").delete().eq("log_id", logId).eq("user_id", userId);
  if (error && error.code !== "23505") return savedError(error, "setKudos");
  return { ok: true, id: logId };
}

export async function addRideComment(logId: string, body: string, atMs: number | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("ride_comments").insert({ log_id: logId, user_id: userId, body, at_ms: atMs });
  return error ? savedError(error, "addRideComment") : { ok: true, id: logId };
}

export async function deleteRideComment(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("ride_comments").delete().eq("id", id).select("id");
  if (error) return savedError(error, "deleteRideComment");
  return data?.length ? { ok: true, id } : { ok: false, error: "That comment isn't yours to delete." };
}
