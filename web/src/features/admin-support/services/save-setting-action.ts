"use server";
import { revalidatePath } from "next/cache";
import { forgetLiveSettings } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";
import { parseSetting } from "../domain/parse-setting";
import type { SettingRow } from "../domain/setting-row";

const KEY = /^[a-z0-9_]{2,60}$/;

/** Saves one setting. Checks here first, then the database checks admin, owner and the setting's own rule again. */
export async function saveSettingAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const key = String(f.get("key") ?? "");
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  if (!KEY.test(key)) return { error: "Reload the page and try again." };
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { data: rule } = await sb.schema("horsegpt").from("system_settings")
    .select("value_kind,min_value,max_value,max_length,nullable").eq("key", key).maybeSingle();
  if (!rule) return { error: "That setting is gone. Reload the page." };
  const parsed = parseSetting(rule as Pick<SettingRow, "value_kind" | "min_value" | "max_value" | "max_length" | "nullable">,
    String(f.get("value") ?? ""));
  if ("error" in parsed) return { error: parsed.error };
  const { error } = await sb.schema("horsegpt").rpc("admin_set_setting", { p_key: key, p_value: parsed.value, p_reason: reason });
  if (error) {
    if (error.message.includes("Only the Owner")) return { error: "Only the Owner can change this one." };
    if (error.message.includes("HG_BAD_VALUE")) return { error: `That doesn't fit: ${error.message.replace(/^.*HG_BAD_VALUE:\s*/, "")}.` };
    return { error: "It didn't save. Try again." };
  }
  forgetLiveSettings();
  revalidatePath("/admin/settings");
  return { done: "Saved. It works from the next question; nothing to redeploy." };
}
