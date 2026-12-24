"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { CHANGE_TYPES } from "../domain/change-request-view";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

const RATIONALE_MIN = 8;

export async function createChangeRequestAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const changeType = String(f.get("change_type") ?? "").trim();
  const itemId = String(f.get("item_id") ?? "").trim();
  const rationale = String(f.get("rationale") ?? "").trim();
  const prLink = String(f.get("pr_link") ?? "").trim();
  const reason = String(f.get("reason") ?? "").trim();
  if (!CHANGE_TYPES.includes(changeType as (typeof CHANGE_TYPES)[number])) {
    return { error: "Pick a change type: add, remove, reorder or rescope." };
  }
  if (itemId.length < 2) return { error: "Name the roadmap item this change is about." };
  if (rationale.length < RATIONALE_MIN) return { error: "Write why the roadmap should change, in at least 8 letters." };
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_create_roadmap_change_request", {
    p_change_type: changeType,
    p_item_id: itemId,
    p_rationale: rationale,
    p_pr_link: prLink || null,
    p_reason: reason,
  });
  if (error) {
    if (error.message.includes("does not exist")) return { error: "Roadmap change-request migration isn't applied yet." };
    return { error: saidError(error) };
  }
  revalidatePath("/admin/roadmap");
  revalidatePath("/studio/roadmap");
  return { done: `Logged a ${changeType} request for ${itemId}.` };
}
