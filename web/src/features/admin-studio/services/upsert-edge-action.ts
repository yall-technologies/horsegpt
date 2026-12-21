"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function upsertEdgeAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("graph_upsert_temporal_edge", {
    p_from: String(f.get("from") ?? ""),
    p_from_type: String(f.get("from_type") ?? "animal"),
    p_relation: String(f.get("relation") ?? "owned_by"),
    p_to: String(f.get("to") ?? ""),
    p_to_type: String(f.get("to_type") ?? "person"),
    p_provenance: "given",
    p_visibility: "members",
    p_confidence: 1,
  });
  if (error) return { error: "The edge didn't save. Try again." };
  revalidatePath("/studio/pathways");
  return { done: "Edge saved." };
}
