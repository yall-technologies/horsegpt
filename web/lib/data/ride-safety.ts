import "server-only";
import { cookies } from "next/headers";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";

// ---- safety check-ins -----------------------------------------------------------
// The check-in itself is private (lockbox). There's no "my open check-in" function, so the phone that
// started it keeps its id in a cookie until the rider finishes.
export const CHECKIN_COOKIE = "hg_checkin";
export type MyCheckin = { id: string; backAt: string; late: boolean };
export async function myCheckin(): Promise<MyCheckin | null> {
  const raw = (await cookies()).get(CHECKIN_COOKIE)?.value ?? "";
  const [id, backAt] = decodeURIComponent(raw).split("|");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || !backAt || Number.isNaN(Date.parse(backAt))) return null;
  return { id, backAt, late: Date.parse(backAt) < Date.now() };
}

export type Watcher = { user_id: string; display_name: string; why: string };
const WHY: Record<string, string> = {
  invited_you: "Invited you", you_invited: "You invited them", follow_each_other: "You follow each other",
  same_team: "Same barn or team", same_event: "Same event", same_association: "Same association", follow: "You follow them",
};

/** People I know on HorseGPT: connections and members I follow. */
export async function watcherChoices(): Promise<Loaded<Watcher>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const [conn, fol] = await Promise.all([
    sb.rpc("my_connections", { p_limit: 200 }),
    sb.from("follows").select("target_id").eq("follower", userId).eq("target_kind", "member").limit(200),
  ]);
  const byId = new Map<string, Watcher>();
  for (const r of (conn.data ?? []) as { user_id: string; display_name: string; reason: string }[]) {
    if (!byId.has(r.user_id)) byId.set(r.user_id, { user_id: r.user_id, display_name: r.display_name, why: WHY[r.reason] ?? "You know them" });
  }
  const missing = ((fol.data ?? []) as { target_id: string }[]).map((f) => f.target_id).filter((id) => !byId.has(id));
  const cards = await Promise.all(missing.slice(0, 50).map((id) => sb.rpc("member_card", { p_user: id })));
  cards.forEach((c) => {
    const card = (c.data as { user_id: string; display_name: string }[] | null)?.[0];
    if (card) byId.set(card.user_id, { user_id: card.user_id, display_name: card.display_name, why: (WHY.follow ?? "") });
  });
  const failed = Boolean(conn.error && fol.error);
  return { rows: [...byId.values()].sort((a, b) => a.display_name.localeCompare(b.display_name)), failed };
}

export async function searchWatchers(q: string): Promise<Loaded<Watcher>> {
  const { sb, userId } = await db();
  if (!userId || q.trim().length < 2) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("member_search", { p_q: q.trim().slice(0, 60), p_limit: 20 });
  const out = loaded((data ?? []) as { user_id: string; display_name: string; city: string | null; residence_state: string | null }[], error, "member_search");
  return {
    rows: out.rows.map((r) => ({ user_id: r.user_id, display_name: r.display_name, why: [r.city, r.residence_state].filter(Boolean).join(", ") || "Member" })),
    failed: out.failed,
  };
}

/** Turns database errors from the safety functions into plain words. */
function safetyError(e: { message?: string } | null): string {
  const m = e?.message ?? "";
  if (m.includes("HG_TIME")) return "Pick a time back within the next 2 days.";
  if (m.includes("HG_WATCHERS: pick 1")) return "Pick at least 1 person (up to 10) to watch over your ride.";
  if (m.includes("HG_WATCHERS")) return "One of the people you picked can't be told right now. Pick someone else.";
  if (m.includes("HG_NOT_FOUND")) return "That check-in is already finished.";
  return "That didn't go through. Check your signal and try again.";
}

export async function safetyStart(backAt: string, watchers: string[], animalId: string | null, key: string | null, attempt: number): Promise<{ ok: true; id: string; backAt: string } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  // The key stays the same for every try of one Start, so a try whose answer was lost doesn't become a second check-in.
  // The answer is the check-in that is really on: a try that lands after a newer one is not used.
  const { data, error } = await sb.rpc("safety_start", { p_expected_back: backAt, p_watchers: watchers, p_animal: animalId, p_key: key, p_try: attempt });
  const on = (data as { id: string; expected_back_at: string }[] | null)?.[0];
  if (error || !on) return { ok: false, error: safetyError(error) };
  return { ok: true, id: on.id, backAt: new Date(on.expected_back_at).toISOString() };
}
export async function safetyPing(id: string, lat: number, lng: number): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.rpc("safety_ping", { p_id: id, p_lat: lat, p_lng: lng });
  if (error) return { ok: false, error: safetyError(error) };
  return { ok: true, id };
}
export async function safetyDone(id: string): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.rpc("safety_done", { p_id: id });
  if (error) return { ok: false, error: safetyError(error) };
  return { ok: true, id };
}
export async function safetyAlert(id: string, lat: number | null, lng: number | null): Promise<Saved<number>> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("safety_alert_now", { p_id: id, p_lat: lat, p_lng: lng });
  if (error) return { ok: false, error: safetyError(error) };
  return { ok: true, id: Number(data ?? 0) };
}

export type Watching = {
  id: string; rider_name: string; animal_name: string | null; expected_back_at: string; status: string;
  last_lat: number | null; last_lng: number | null; last_seen_at: string | null; started_at: string;
};
export async function safetyWatching(): Promise<Loaded<Watching>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("safety_watching");
  return loaded((data ?? []) as Watching[], error, "safety_watching");
}
