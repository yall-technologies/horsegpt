"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@core/i18n/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function claimBuildAction(_: { error?: string; done?: string }, f: FormData) {
  const t = await getT();
  if (!(await isStudioAdminNow())) return { error: t("studio.adminOnly") };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: t("studio.reasonMin", { n: min }) };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("builder_claim_next", { p_reason: reason });
  if (error) {
    if (error.message.includes("one build")) return { error: t("builder.claimBusy") };
    if (error.message.includes("does not exist")) return { error: t("builder.claimOff") };
    return { error: t("builder.claimFail") };
  }
  revalidatePath("/admin/builder");
  revalidatePath("/studio/builder");
  revalidatePath("/admin/roadmap");
  revalidatePath("/studio/roadmap");
  return { done: t("builder.claimed") };
}
