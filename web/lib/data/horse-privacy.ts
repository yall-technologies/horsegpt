import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { audienceLabel, type Audience } from "@/lib/horse-privacy";

// Per-horse "who can see this" settings (change file 20261219052000_horsegpt_e0_horse_places.sql).
//   visibility_defaults (key, label, applies_to, default_audience): admin defaults, all starting Public.
//   horse_field_audiences(p_animal): the owner's view of each detail and whether it is the default.
export type FieldGroup = { key: string; label: string; applies_to: "horse_field" | "new_horse" | "new_page"; default_audience: Audience; updated_at: string };
export type HorseAudience = { group_key: string; label: string; audience: Audience; is_default: boolean; default_audience: Audience };
type Done = { ok: true } | { ok: false; error: string };

const said = (msg?: string) => (msg ?? "").replace(/^HG_[A-Z_]+:\s*/, "") || "That didn't save. Try again.";

export async function fieldGroups() {
  const sb = await supabaseServer();
  return loadRows<FieldGroup>(sb.from("visibility_defaults").select("key,label,applies_to,default_audience,updated_at").order("label"));
}

export async function horseAudiences(animalId: string) {
  const sb = await supabaseServer();
  return loadRows<HorseAudience>(sb.rpc("horse_field_audiences", { p_animal: animalId }));
}

export async function setHorseAudience(animalId: string, group: string, audience: Audience | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("horse_set_field_audience", { p_animal: animalId, p_group: group, p_audience: audience });
  return error ? { ok: false, error: said(error.message) } : { ok: true };
}

export async function setFieldDefault(group: string, audience: Audience, reason: string): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_visibility_default", { p_group: group, p_audience: audience, p_reason: reason });
  return error ? { ok: false, error: said(error.message) } : { ok: true };
}

/** Who sees a new horse unless its owner picks something else, in words. Admin sets it. */
export async function newHorseAudience(): Promise<string> {
  const row = (await fieldGroups()).rows.find((g) => g.key === "new_horse");
  return audienceLabel(row?.default_audience ?? "public");
}
