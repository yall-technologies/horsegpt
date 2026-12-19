import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { ProofView } from "../domain/proof-rows";

const EMPTY: ProofView = { playbooks: [], gaps: [], requests: [] };

/** Locked playbooks, steps still owed and change requests. Admins only (row rules); members get empty lists. */
export async function listProof(): Promise<{ view: ProofView; error: string | null }> {
  const sb = (await supabaseServer()).schema("horsegpt");
  const [p, g, c] = await Promise.all([
    sb.from("playbooks").select("id, version, hash, approval_ref, loaded_at").order("id"),
    sb.from("proof_gaps").select("playbook_id, subject_kind, subject_ref, roadmap_item, step_id, step_name, when_at, status")
      .order("subject_ref").order("step_id"),
    sb.from("change_requests").select("id, kind, target_ids, what, status, created_at").order("created_at", { ascending: false }),
  ]);
  const err = p.error ?? g.error ?? c.error;
  if (err) return { view: EMPTY, error: err.code === "42P01" ? "The playbooks change file isn't applied yet." : "Process proof couldn't load." };
  return { view: { playbooks: p.data ?? [], gaps: g.data ?? [], requests: c.data ?? [] } as ProofView, error: null };
}
