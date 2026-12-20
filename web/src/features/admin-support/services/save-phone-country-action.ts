"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";
import { parsePhoneCountry } from "../domain/parse-phone-country";

/** Adds a phone sign-up country or changes one (turn off in seconds when texts are being abused). Logged with the reason. */
export async function savePhoneCountryAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const row = parsePhoneCountry((k) => (f.has(k) ? String(f.get(k)) : null));
  if ("error" in row) return { error: row.error };
  const sb = await supabaseServer();
  const { error } = await sb.schema("horsegpt").rpc("admin_set_phone_country", {
    p_code: row.code, p_name: row.name, p_dial: row.dial, p_min: row.national_min, p_max: row.national_max,
    p_enabled: row.enabled, p_sort: row.sort_order, p_reason: reason,
  });
  if (error) {
    if (error.message.includes("HG_BAD_VALUE")) return { error: "The United States stays on." };
    if (error.code === "23514") return { error: "One of those values is outside what's allowed (names 2 to 60 letters, 4 to 14 digits)." };
    return { error: "It didn't save. Try again." };
  }
  revalidatePath("/admin/phone-countries");
  return { done: "Saved. Sign-up uses it within 30 seconds; nothing to redeploy." };
}
