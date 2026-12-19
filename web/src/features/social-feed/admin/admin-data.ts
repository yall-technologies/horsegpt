import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// Admin Studio for Corral (spec 9.5 and 10). Every read is admin-only in the database (row security or an admin check).
export type Telemetry = { measure: string; value: number; alert: boolean; note: string };
export type Flag = { key: string; enabled: boolean; description: string; changed_at: string | null; note: string | null };
export type AudienceDefault = { key: string; label: string; default_audience: string };
export type Official = { profile_id: string; added_at: string; profiles: { name: string; slug: string } | null };
export type Item = { id: string; title: string; kind: "stream" | "community"; off: boolean; reason: string | null; at: string };
export type ExportRow = { id: number; at: string; actor: string | null; target_id: string | null; after: { rows?: number } | null };
export type AdminSaved = { ok: true } | { ok: false; error: string };

export const fail = (e: { message?: string; code?: string }): AdminSaved => ({
  ok: false,
  error: isMissing(e) ? "This isn't switched on yet." : /HG_REASON|reason/i.test(e.message ?? "") ? "Say why (5 letters or more)." : "That didn't save. Try again.",
});

export async function telemetry(): Promise<Loaded<Telemetry>> {
  const sb = await supabaseServer();
  return loadRows<Telemetry>(sb.rpc("admin_social_telemetry"));
}
export async function socialFlags(): Promise<Loaded<Flag>> {
  const sb = await supabaseServer();
  return loadRows<Flag>(sb.from("feature_flags").select("key,enabled,description,changed_at,note").like("key", "social\\_%").order("key"));
}
export async function audienceDefaults(): Promise<Loaded<AudienceDefault>> {
  const sb = await supabaseServer();
  return loadRows<AudienceDefault>(sb.from("social_audience_defaults").select("key,label,default_audience").order("key"));
}
export async function officialPages(): Promise<Loaded<Official>> {
  const sb = await supabaseServer();
  return loadRows<Official>(sb.from("social_official_pages").select("profile_id,added_at,profiles(name,slug)").order("added_at"));
}
export async function liveItems(limit: number): Promise<Loaded<Item>> {
  const sb = await supabaseServer();
  const [s, c] = await Promise.all([
    loadRows<{ id: string; title: string; turned_off_at: string | null; turned_off_reason: string | null; created_at: string }>(sb.from("streams").select("id,title,turned_off_at,turned_off_reason,created_at").order("created_at", { ascending: false }).limit(limit)),
    loadRows<{ id: string; name: string; turned_off_at: string | null; turned_off_reason: string | null; created_at: string }>(sb.from("communities").select("id,name,turned_off_at,turned_off_reason,created_at").order("created_at", { ascending: false }).limit(limit)),
  ]);
  const state = s.state !== "ok" ? s.state : c.state;
  const rows: Item[] = [
    ...s.rows.map((r) => ({ id: r.id, title: r.title, kind: "stream" as const, off: !!r.turned_off_at, reason: r.turned_off_reason, at: r.created_at })),
    ...c.rows.map((r) => ({ id: r.id, title: r.name, kind: "community" as const, off: !!r.turned_off_at, reason: r.turned_off_reason, at: r.created_at })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return { rows, state };
}
export async function exportLog(limit: number): Promise<Loaded<ExportRow>> {
  const sb = await supabaseServer();
  return loadRows<ExportRow>(sb.from("audit_log").select("id,at,actor,target_id,after").eq("action", "social.follower_export").order("at", { ascending: false }).limit(limit));
}

async function rpc(fn: string, args: Record<string, unknown>): Promise<AdminSaved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc(fn, args);
  return error ? fail(error) : { ok: true };
}
export const setFlag = (key: string, on: boolean, reason: string) => rpc("admin_set_flag", { p_key: key, p_enabled: on, p_note: reason });
export const setAudienceDefault = (key: string, audience: string, reason: string) => rpc("admin_set_social_audience_default", { p_key: key, p_audience: audience, p_reason: reason });
export const setOfficial = (profile: string, on: boolean, reason: string) => rpc("admin_set_official_page", { p_profile: profile, p_on: on, p_reason: reason });
export const setItemOff = (kind: Item["kind"], id: string, off: boolean, reason: string) => rpc("admin_social_item_off", { p_kind: kind, p_id: id, p_off: off, p_reason: reason });

export async function pageIdBySlug(slug: string): Promise<string | null> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string }>(sb.from("profiles").select("id").eq("slug", slug).limit(1));
  return r.rows[0]?.id ?? null;
}
