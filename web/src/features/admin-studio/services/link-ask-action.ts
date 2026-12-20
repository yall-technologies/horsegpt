"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@core/i18n/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function linkAskAction(_: { error?: string; done?: string }, f: FormData) {
  const t = await getT();
  if (!(await isStudioAdminNow())) return { error: t("studio.adminOnly") };
  const id = String(f.get("id") ?? "");
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: t("studio.reasonMin", { n: min }) };
  const proof = String(f.get("proof") ?? "").trim();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_link_ask", {
    p_id: id,
    p_roadmap: String(f.get("roadmap") ?? "").trim() || null,
    p_pr: String(f.get("pr") ?? "").trim() || null,
    p_proof: proof || null,
    p_feature: String(f.get("feature") ?? "").trim() || null,
    p_message: String(f.get("message") ?? "").trim() || null,
    p_reason: reason,
  });
  if (error) return { error: error.message.includes("does not exist") ? t("asks.linkOff") : t("asks.linkFail") };
  revalidatePath("/admin/asks");
  revalidatePath("/studio/asks");
  revalidatePath("/admin/proof");
  revalidatePath("/studio/proof");
  return { done: t("asks.linked") };
}
