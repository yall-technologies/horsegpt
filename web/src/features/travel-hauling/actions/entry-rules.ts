"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isState } from "@/lib/travel/states";
import { saveEntryRule } from "../data/entry-rules";
import { RULE_FIELDS } from "../domain/entry-rule-form";
import { numberIn, text, type FormResult } from "../domain/form";

/** Staff only; the database checks it again. */
export async function saveEntryRuleAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!(await getMe())?.isAdmin) return { ok: false, message: "Only staff can change a state's rule." };
  const state = text(f, "state");
  if (!isState(state)) return { ok: false, message: "Pick a state." };
  const rule: Record<string, string | number | null> = {};
  for (const field of RULE_FIELDS) {
    const value = field.kind === "days" ? numberIn(f, field.name, 1, field.max) : text(f, field.name, field.max) || null;
    if (value === "bad") return { ok: false, message: `Days is a whole number up to ${field.max}.` };
    if (field.required && !value) return { ok: false, message: `Fill in: ${field.label.toLowerCase()}.` };
    rule[field.name] = value;
  }
  if (!/^https:\/\/\S+$/.test(String(rule.source_url))) return { ok: false, message: "The page address starts with https://" };
  const r = await saveEntryRule(state, rule);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/travel/entry-rules");
  return { ok: true, message: "Saved." };
}
