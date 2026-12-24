import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { ClaimField, ClaimStatus } from "@/lib/community-core";
import { createUpload, storeFile, type Result, type UploadFile } from "@features/uploads-documents/server";
import { isUuid, packNote, type Claim } from "./community";
import { fail, ok } from "./community-shared";

export type NewClaim = {
  target_kind: Claim["target_kind"]; target_id: string; target_label: string; field: ClaimField; current_value: string | null;
  proposed_value: string; reason: string; link: string | null; posted_at: string | null;
};

// Our record kinds -> data_fixes.target_kind / kind. A horse page id is "a-<uuid>"; anything else is a registry id.
function fixTarget(c: NewClaim): { target_kind: string; target_id: string; kind: string } {
  const id = c.target_id.replace(/^a-/, "").slice(0, 80);
  if (c.target_kind === "result") return { target_kind: "result", target_id: id, kind: "wrong_result" };
  if (c.target_kind === "event") return { target_kind: "event", target_id: id, kind: c.field === "not_real" ? "other" : "fix" };
  if (c.target_kind === "person") return { target_kind: "rider_profile", target_id: id, kind: "merge" };
  const horse = isUuid(id) ? "animal" : "registry_horse";
  return { target_kind: horse, target_id: id, kind: c.target_kind === "parentage" ? "wrong_pedigree" : c.field === "not_real" ? "other" : "fix" };
}

const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
/** The same claim, already saved and still open: sent again because the first answer got lost. The same file always keeps the same upload ID, so different proof is a new claim. */
async function alreadyFiled(userId: string, row: Record<string, unknown>, evidence: string[]): Promise<string | null> {
  const sb = await supabaseServer();
  let q = sb.from("data_fixes").select("id, evidence").eq("reporter", userId).eq("status", "open");
  for (const [column, value] of Object.entries(row)) q = value === null ? q.is(column, null) : q.eq(column, value as string);
  const { data, error } = await q.order("created_at");
  if (error) console.error("claims: looking for the same claim", error.message);
  return ((data ?? []) as { id: string; evidence: string[] }[]).find((r) => same(r.evidence, evidence))?.id ?? null;
}

// Stores the proof first (member's private folder, registered as uploads), then files the claim as a data_fixes row for a person to review.
export async function fileClaim(userId: string, claimId: string, c: NewClaim, files: File[]): Promise<Result<{ id: string; status: ClaimStatus; expected_by: string | null }>> {
  const t = fixTarget(c);
  const row = {
    target_kind: t.target_kind, target_id: t.target_id, kind: t.kind, field: c.field, suggested_value: c.proposed_value.slice(0, 500),
    label: c.target_label.slice(0, 120), current_value: c.current_value?.slice(0, 500) ?? null, reason: c.reason?.slice(0, 280) || null,
    link: c.link && /^https?:\/\/\S+$/.test(c.link) ? c.link.slice(0, 1000) : null,
  };
  const status: ClaimStatus = files.length || c.link ? "filed" : "question";
  const stored: UploadFile[] = [];
  for (const [i, f] of files.entries()) {
    const s = await storeFile(userId, `evidence/${claimId}`, i, f);
    if (!s.ok) return s;
    stored.push(s.data);
  }
  const reg = stored.length ? await createUpload(claimId, stored, "other") : null;
  if (reg && !reg.ok) return reg;
  const evidence = reg?.data.map((r) => r.uploadId) ?? [];
  const before = await alreadyFiled(userId, row, evidence);
  if (before) return ok({ id: before, status, expected_by: null });
  const sb = await supabaseServer();
  const { data, error } = await sb.from("data_fixes").insert({ ...row, evidence, note: packNote(c) }).select("id").single();
  if (error) return fail(error, "Sending claims");
  return ok({ id: (data as { id: string } | null)?.id ?? claimId, status, expected_by: null });
}
