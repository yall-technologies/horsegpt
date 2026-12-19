import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { ModelChoice, PresetLabels } from "../model-route";

// What members see in the model picker: the admin-named presets. Never a model id. null = that preset is off.
export type { PresetLabels };

export async function presetLabels(): Promise<PresetLabels> {
  const sb = supabaseService();
  const out: PresetLabels = { fast: null, deep: null };
  if (!sb) return out;
  const { data } = await sb.from("ai_presets").select("slug, member_label").eq("enabled", true).in("slug", ["fast", "deep"]);
  for (const r of (data ?? []) as { slug: ModelChoice; member_label: string }[]) out[r.slug] = r.member_label;
  return out;
}
