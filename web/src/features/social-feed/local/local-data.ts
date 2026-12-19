import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { fail, type Done } from "../feed/social-data";
import { memberHandles } from "../people/handles";

// Corral W36 (S20): check-ins, Footsteps, Local and area alerts. Reads run as the member (row security).
export type Checkin = { id: string; user_id: string; name: string; handle: string | null; place_kind: string; place_id: string | null;
  place_name: string; lat: number | null; lng: number | null; note: string | null; created_at: string; miles: number | null };
export type Step = { place_kind: string; place_id: string | null; place_name: string; state: string | null; visits: number; last_at: string; lat: number | null; lng: number | null };
export type Alert = { id: string; kind: string; level: "yellow" | "red"; title: string; body: string | null; source: string; source_url: string | null; expires_at: string; read: boolean };
export type Spot = { lat: number | null; lng: number | null; state: string | null };
export type NewCheckin = { place_kind: "event" | "profile" | "spot"; place_id: string | null; place_name: string; lat: number | null; lng: number | null; note: string | null; audience: string };
export type NewAlert = { kind: string; level: "yellow" | "red"; title: string; body: string | null; source: string; source_url: string | null;
  state: string | null; lat: number | null; lng: number | null; radius_miles: number | null; expires_at: string };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

async function run(fn: (sb: Sb) => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    return error ? fail(error) : { ok: true, data: null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}

export async function localCheckins(limit: number): Promise<Loaded<Checkin>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Checkin, "name" | "handle">>(sb.rpc("local_checkins", { p_limit: limit }));
  const ids = r.rows.map((c) => c.user_id);
  const [cards, h] = await Promise.all([
    Promise.all([...new Set(ids)].map((u) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("member_card", { p_user: u })))),
    memberHandles(ids),
  ]);
  const n = new Map(cards.flatMap((c) => c.rows.map((x) => [x.user_id, x.display_name] as const)));
  return { ...r, rows: r.rows.map((c) => ({ ...c, name: n.get(c.user_id) ?? "Member", handle: h.get(c.user_id) ?? null })) };
}
export async function myFootsteps(): Promise<Loaded<Step>> {
  const sb = await supabaseServer();
  return loadRows<Step>(sb.from("footsteps").select("place_kind, place_id, place_name, state, visits, last_at, lat, lng").order("last_at", { ascending: false }));
}
export async function myAlerts(): Promise<Loaded<Alert>> {
  const sb = await supabaseServer();
  return loadRows<Alert>(sb.rpc("my_area_alerts"));
}
export async function mySpot(): Promise<Spot> {
  const sb = await supabaseServer();
  const r = await loadRows<Spot>(sb.rpc("my_local_spot"));
  return r.rows[0] ?? { lat: null, lng: null, state: null };
}
export const addCheckin = (c: NewCheckin) => run((sb) => sb.from("checkins").insert({
  place_kind: c.place_kind, place_id: c.place_id, place_name: c.place_name, lat: c.lat, lng: c.lng, note: c.note, audience: c.audience,
}));
export const removeCheckin = (id: string) => run((sb) => sb.from("checkins").delete().eq("id", id));
export const readAlert = (id: string) => run((sb) => sb.from("alert_reads").upsert({ alert_id: id }, { onConflict: "user_id,alert_id" }));
export const setSpot = (me: string, lat: number | null, lng: number | null) =>
  run((sb) => sb.from("social_member_prefs").upsert({ user_id: me, local_lat: lat, local_lng: lng }, { onConflict: "user_id" }));
export const postAlert = (a: NewAlert) => run((sb) => sb.from("area_alerts").insert({
  kind: a.kind, level: a.level, title: a.title, body: a.body, source: a.source, source_url: a.source_url,
  state: a.state, lat: a.lat, lng: a.lng, radius_miles: a.radius_miles, expires_at: a.expires_at,
}));
