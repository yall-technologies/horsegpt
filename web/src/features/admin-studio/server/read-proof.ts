import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { BuilderRunRow, EditRow, GapRow, PlaybookRow, ProofRunRow } from "../domain/proof-rows";

export async function listPlaybooks() {
  const sb = await supabaseServer();
  return loadRows<PlaybookRow>(
    sb.from("playbooks").select("playbook_id, version, hash, approval_ref, sync_no").order("playbook_id"),
  );
}

export async function listProofGaps() {
  const sb = await supabaseServer();
  return loadRows<GapRow>(
    sb.from("proof_gaps").select("run_id, playbook_id, subject_kind, subject_ref, roadmap_item, step_id, step_name, when_at, status")
      .order("playbook_id"),
  );
}

export async function listProofRuns() {
  const sb = await supabaseServer();
  return loadRows<ProofRunRow>(
    sb.from("proof_runs").select("id, playbook_id, subject_kind, subject_ref, roadmap_item, status").order("started_at", { ascending: false }),
  );
}

export async function listEdits() {
  const sb = await supabaseServer();
  return loadRows<EditRow>(
    sb.from("edit_registry").select("id, edit_id, feature_id, reason, message_ref, roadmap_item, created_at")
      .order("created_at", { ascending: false }),
  );
}

export async function listBuilderRuns() {
  const sb = await supabaseServer();
  return loadRows<BuilderRunRow>(
    sb.from("builder_runs").select("id, roadmap_item, playbook_id, branch, status, claimed_at").order("claimed_at", { ascending: false }),
  );
}

