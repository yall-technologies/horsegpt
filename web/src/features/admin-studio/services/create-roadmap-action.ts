"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

const CITATION_PREFIXES = ["drive:", "git-tag:archive/"] as const;

export async function createRoadmapItemAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const itemId = String(f.get("item_id") ?? "").trim();
  const seqRaw = String(f.get("sequence_order") ?? "").trim();
  const sequenceOrder = Number(seqRaw);
  const pillar = String(f.get("pillar") ?? "").trim();
  const title = String(f.get("title") ?? "").trim();
  const spec = String(f.get("spec") ?? "").trim();
  const sourceCitation = String(f.get("source_citation") ?? "").trim();
  const kind = String(f.get("kind") ?? "story").trim() === "epic" ? "epic" : "story";
  const parentId = String(f.get("parent_id") ?? "").trim();
  const reason = String(f.get("reason") ?? "").trim();

  if (itemId.length < 2) return { error: "Enter a unique item ID (for example S-0-04-10)." };
  if (!Number.isInteger(sequenceOrder) || sequenceOrder < 0) return { error: "Sequence order must be a whole number 0 or higher." };
  if (pillar.length < 1) return { error: "Enter a pillar (for example P0, P3, PD)." };
  if (title.length < 1) return { error: "Enter a title for the roadmap item." };
  if (!CITATION_PREFIXES.some((p) => sourceCitation.startsWith(p))) {
    return { error: "Source citation must start with drive: or git-tag:archive/." };
  }
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };

  const sb = await supabaseServer();
  const { error } = await sb.rpc("studio_create_roadmap_item", {
    p_item_id: itemId,
    p_sequence_order: sequenceOrder,
    p_pillar: pillar,
    p_title: title,
    p_spec: spec,
    p_source_citation: sourceCitation,
    p_kind: kind,
    p_parent_id: parentId || null,
    p_reason: reason,
  });
  if (error) {
    if (error.message.includes("does not exist")) return { error: "Roadmap tracker migration isn't applied yet." };
    if (error.message.includes("duplicate key")) return { error: `Item ID ${itemId} already exists.` };
    return { error: saidError(error) };
  }
  revalidatePath("/admin/roadmap");
  revalidatePath("/studio/roadmap");
  return { done: `Saved ${itemId} to IDEA_BACKLOG.` };
}
