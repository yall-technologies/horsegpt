import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import type { FieldLevel, MemberField, PostDefault } from "../config/fields";

// Corral settings (C19): set once. Every read falls back to the Admin Studio default in the database.
export type MemberPrefs = { post_audience: PostDefault | null; share_on_follow: boolean | null };
export type FieldPick = { field_key: MemberField; level: FieldLevel };
export type HiddenPerson = { user_id: string; name: string | null; hidden_at: string };
type Saved = { ok: boolean; missing?: boolean };
const done = (error: { code?: string; message?: string } | null): Saved => (error ? { ok: false, missing: isMissing(error) } : { ok: true });

export async function myPostAudience(): Promise<PostDefault> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_post_audience");
  return !error && (data === "followers" || data === "only_me") ? data : "everyone";
}

export async function myPrefs(): Promise<Loaded<MemberPrefs>> {
  const sb = await supabaseServer();
  return loadRows<MemberPrefs>(sb.from("social_member_prefs").select("post_audience,share_on_follow").limit(1));
}

export async function savePrefs(p: MemberPrefs): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.from("social_member_prefs").upsert({ post_audience: p.post_audience, share_on_follow: p.share_on_follow, updated_at: new Date().toISOString() });
  return done(error);
}

export async function myFieldPicks(): Promise<Loaded<FieldPick>> {
  const sb = await supabaseServer();
  return loadRows<FieldPick>(sb.from("social_field_settings").select("field_key,level"));
}

export async function saveFieldPicks(picks: FieldPick[]): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.from("social_field_settings").upsert(picks.map((p) => ({ ...p, set_at: new Date().toISOString() })));
  return done(error);
}

export async function personPageDefault(): Promise<FieldLevel> {
  const sb = await supabaseServer();
  const { data } = await sb.from("social_audience_defaults").select("default_audience").eq("key", "person_page").maybeSingle();
  const v = (data as { default_audience?: string } | null)?.default_audience;
  return v === "members" || v === "followers" || v === "owner" ? v : "public";
}

export async function myCircleHides(): Promise<Loaded<HiddenPerson>> {
  const sb = await supabaseServer();
  return loadRows<HiddenPerson>(sb.rpc("my_circle_hides"));
}

export async function setCircleHide(userId: string, on: boolean): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = on
    ? await sb.from("circle_hides").upsert({ hidden_user_id: userId }, { onConflict: "user_id,hidden_user_id", ignoreDuplicates: true })
    : await sb.from("circle_hides").delete().eq("hidden_user_id", userId);
  return done(error);
}

export async function isCircleHidden(userId: string): Promise<boolean> {
  const sb = await supabaseServer();
  const r = await loadRows<{ hidden_user_id: string }>(sb.from("circle_hides").select("hidden_user_id").eq("hidden_user_id", userId).limit(1));
  return r.rows.length > 0;
}
