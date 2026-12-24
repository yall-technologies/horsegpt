"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { ROADMAP_STATUSES, type RoadmapStatus } from "../domain/studio-rows";
import { isStudioAdminNow } from "../server/require-studio-admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUS = new Set<string>(ROADMAP_STATUSES);

function isChecked(f: FormData, name: string): boolean {
  return f.get(name) === "on" || f.get(name) === "true";
}

export async function updateRoadmapItemAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "").trim();
  const status = String(f.get("status") ?? "").trim() as RoadmapStatus;
  const liveCommitSha = String(f.get("live_commit_sha") ?? "").trim();
  const reason = String(f.get("reason") ?? "").trim();

  if (!UUID.test(id)) return { error: "Invalid roadmap item id." };
  if (!VALID_STATUS.has(status)) return { error: "Invalid roadmap status." };
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };

  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_update_roadmap_item", {
    p_id: id,
    p_status: status,
    p_schema_migrated: isChecked(f, "schema_migrated"),
    p_ui_wired: isChecked(f, "ui_wired"),
    p_e2e_tested: isChecked(f, "e2e_tested"),
    p_gate_sh_passed: isChecked(f, "gate_sh_passed"),
    p_prod_sha_verified: isChecked(f, "prod_sha_verified"),
    p_live_commit_sha: liveCommitSha || null,
    p_reason: reason,
  });
  if (error) {
    if (error.message.includes("uq_one_active_build")) {
      return { error: "Blocked by uq_one_active_build: only one roadmap item may be in ACTIVE_BRANCH at a time." };
    }
    if (error.message.includes("HG_GATE_LOCKED")) {
      return { error: error.message.replace(/^.*HG_GATE_LOCKED:\s*/, "Blocked by DONE_LIVE gate: ") };
    }
    return { error: saidError(error) };
  }
  revalidatePath("/admin/roadmap");
  revalidatePath("/studio/roadmap");
  return { done: "Roadmap item updated." };
}
