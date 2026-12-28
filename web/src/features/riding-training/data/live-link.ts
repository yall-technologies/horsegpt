import "server-only";
import { db, loaded, type Loaded, type Saved } from "@core/data/db";
import { MS_PER_MINUTE } from "@core/config/units";

// Live location links. Everything goes through the live_link_* functions: only the rider starts, moves or stops one.
export type MyLiveLink = { token: string; expiresAt: string };
export type LiveView = {
  rider_name: string; horse_name: string | null; lat: number | null; lng: number | null; seen_at: string | null; battery: number | null; started_at: string; expires_at: string;
};
/** minutesAgo: since the phone last sent a place. */
export type LiveNow = LiveView & { minutesAgo: number };
const TOKEN = /^[0-9a-f]{64}$/;

export async function myLiveLink(): Promise<MyLiveLink | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("ride_live_links").select("token,expires_at").eq("user_id", userId).is("stopped_at", null)
    .gt("expires_at", new Date().toISOString()).order("started_at", { ascending: false }).limit(1).maybeSingle();
  const r = data as { token: string; expires_at: string } | null;
  return r ? { token: r.token, expiresAt: r.expires_at } : null;
}

export type YoungRiderLink = { id: string; rider_name: string; token: string; started_at: string; expires_at: string };
/** Live links on right now for the young riders I'm the linked parent of. */
export async function youngRiderLinks(): Promise<Loaded<YoungRiderLink>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("live_links_watching");
  return loaded((data ?? []) as YoungRiderLink[], error, "live_links_watching");
}

export async function startLiveLink(animalId: string | null): Promise<Saved<MyLiveLink>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.rpc("live_link_start", { p_animal: animalId });
  const r = (data as { token: string; expires_at: string }[] | null)?.[0];
  if (error?.message.includes("HG_OFF")) return { ok: false, error: "Live links are switched off right now." };
  if (error || !r) return { ok: false, error: "The link didn't start. Check your signal and try again." };
  return { ok: true, id: { token: r.token, expiresAt: r.expires_at } };
}

export async function stopLiveLink(): Promise<boolean> {
  const { sb } = await db();
  return !(await sb.rpc("live_link_stop")).error;
}

export async function pingLiveLink(lat: number, lng: number, battery: number | null): Promise<"sent" | "over" | "failed"> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("live_link_ping", { p_lat: lat, p_lng: lng, p_battery: battery });
  return error ? "failed" : data === true ? "sent" : "over";
}

/** What the person holding the link sees. link null: wrong, ended, or not theirs to open. */
export async function readLiveLink(token: string): Promise<{ link: LiveNow | null; failed: boolean }> {
  if (!TOKEN.test(token)) return { link: null, failed: false };
  const { sb } = await db();
  const { data, error } = await sb.rpc("live_link_read", { p_token: token });
  const k = (data as LiveView[] | null)?.[0];
  const minutesAgo = k?.seen_at ? Math.max(0, Math.floor((Date.now() - Date.parse(k.seen_at)) / MS_PER_MINUTE)) : 0;
  return { link: k ? { ...k, minutesAgo } : null, failed: Boolean(error) };
}
