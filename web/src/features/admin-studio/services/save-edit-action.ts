"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@core/i18n/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function saveEditAction(_: { error?: string; done?: string }, f: FormData) {
  const t = await getT();
  if (!(await isStudioAdminNow())) return { error: t("studio.adminOnly") };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: t("studio.reasonMin", { n: min }) };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_save_edit", {
    p_feature: String(f.get("feature") ?? "").trim(),
    p_reason: reason,
    p_message: String(f.get("message") ?? "").trim(),
    p_roadmap: String(f.get("roadmap") ?? "").trim() || null,
  });
  if (error) return { error: error.message.includes("does not exist") ? t("registry.saveOff") : t("registry.saveFail") };
  revalidatePath("/admin/registry");
  revalidatePath("/studio/registry");
  return { done: t("registry.saved") };
}
