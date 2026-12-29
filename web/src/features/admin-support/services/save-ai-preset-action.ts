"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { parseAiPreset } from "../domain/parse-ai-preset";
import { parseAiWait } from "../domain/parse-ai-wait";
import { adminReason } from "./admin-reason";

const PRIORITY = /^[1-9]$/;
const KEY_PREFIX = "prio:".length;

/** Saves a preset's member-facing name and which models stand behind it, each at a priority (1 tried first) or off. */
export async function saveAiPresetAction(_: FormState, f: FormData): Promise<FormState> {
  const who = await adminReason(f);
  if ("error" in who) return who;
  const p = parseAiPreset((k) => (f.has(k) ? String(f.get(k)) : null));
  if ("error" in p) return p;
  const sb = (await supabaseServer()).schema("horsegpt");
  const saved = await sb.rpc("admin_save_ai_preset", { p_slug: p.slug, p_label: p.label, p_description: p.description, p_enabled: p.enabled, p_sort: p.sort, p_reason: who.reason });
  if (saved.error) return { error: "It didn't save. Try again." };
  for (const [k, v] of f.entries()) {
    if (!k.startsWith("prio:")) continue;
    const val = String(v);
    const model = k.slice(KEY_PREFIX), typed = String(f.get(`wait:${model}`) ?? "").trim();
    if (val === String(f.get(`was:${model}`) ?? "") && (val === "" || typed === String(f.get(`waswait:${model}`) ?? ""))) continue; // unchanged: nothing to write or log
    const wait = parseAiWait(typed);
    if (wait !== null && typeof wait !== "number") return wait;
    if (val !== "" && !PRIORITY.test(val)) return { error: "Priority is 1 to 9, or Off." };
    const { error } = await sb.rpc("admin_set_preset_model_wait", { p_preset: p.slug, p_model: model, p_priority: val === "" ? null : Number(val), p_timeout_ms: wait, p_reason: who.reason });
    if (error) return { error: "A model choice didn't save. Try again." };
  }
  revalidatePath("/admin/ai-accounts");
  return { done: "Saved. Members see the new name and answers use the new order within seconds." };
}
