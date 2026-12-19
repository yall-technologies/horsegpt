import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "./safe";
import type { Audience } from "@/lib/horse-privacy";

// Per-horse "who can see this" settings (change file 20261219052000_horsegpt_e0_horse_places.sql).
//   horse_field_groups (key, label, default_audience): one row per kind of detail; admins change the default.
//   horse_field_audiences(p_animal): the owner's view of each detail and whether it is the default.
export type FieldGroup = { key: string; label: string; default_audience: Audience; updated_at: string };
export type HorseAudience = { group_key: string; label: string; audience: Audience; is_default: boolean; default_audience: Audience };
type Done = { ok: true } | { ok: false; error: string };

const said = (msg?: string) => (msg ?? "").replace(/^HG_[A-Z_]+:\s*/, "") || "That didn't save. Try again.";

export async function fieldGroups() {
  const sb = await supabaseServer();
  return loadRows<FieldGroup>(sb.from("horse_field_groups").select("key,label,default_audience,updated_at").order("label"));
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
  const { error } = await sb.rpc("admin_set_horse_field_default", { p_group: group, p_audience: audience, p_reason: reason });
  return error ? { ok: false, error: said(error.message) } : { ok: true };
}
