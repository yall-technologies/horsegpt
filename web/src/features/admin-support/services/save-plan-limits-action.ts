"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";
import { parsePlanLimits } from "../domain/parse-plan-limits";
import type { PlanLimitRow } from "../domain/plan-limit-row";
import { PLAN_LIMIT_COLS } from "../domain/plan-limit-cols";

const SLUG = /^[a-z][a-z0-9_]{1,30}$/;

/** Saves one plan's limits in one step. The database checks Owner, the allowed fields and every value again. */
export async function savePlanLimitsAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const slug = String(f.get("slug") ?? "");
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  if (!SLUG.test(slug)) return { error: "Reload the page and try again." };
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { data: before } = await sb.schema("horsegpt").from("plans").select(PLAN_LIMIT_COLS).eq("slug", slug).maybeSingle();
  if (!before) return { error: "That plan is gone. Reload the page." };
  const parsed = parsePlanLimits(before as PlanLimitRow, (k) => (f.has(k) ? String(f.get(k)) : null));
  if ("error" in parsed) return { error: parsed.error };
  if (Object.keys(parsed.patch).length === 0) return { error: "Nothing changed." };
  const { error } = await sb.schema("horsegpt").rpc("admin_set_plan_limits", { p_slug: slug, p_patch: parsed.patch, p_reason: reason });
  if (error) {
    if (error.message.includes("Only the Owner")) return { error: "Only the Owner can change plans." };
    if (error.code === "23514") return { error: "One of those numbers is outside what the plan allows." };
    return { error: "It didn't save. Try again." };
  }
  revalidatePath("/admin/plans");
  revalidatePath("/plans");
  return { done: "Saved. Members get the new limits on their next question; nothing to redeploy." };
}
