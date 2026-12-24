"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function decideChangeRequestAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "").trim();
  const decision = String(f.get("decision") ?? "").trim();
  const reason = String(f.get("reason") ?? "").trim();
  if (!id) return { error: "Missing change request id." };
  if (decision !== "accepted" && decision !== "rejected") return { error: "Decision must be accepted or rejected." };
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_decide_roadmap_change_request", {
    p_id: id,
    p_decision: decision,
    p_reason: reason,
  });
  if (error) return { error: saidError(error) };
  revalidatePath("/admin/roadmap");
  revalidatePath("/studio/roadmap");
  return { done: decision === "accepted" ? "Change request accepted." : "Change request rejected." };
}
