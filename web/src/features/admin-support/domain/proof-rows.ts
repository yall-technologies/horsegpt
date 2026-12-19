// What the admin Process proof tab shows: the locked playbooks, the open change requests and every step still owed.
export type PlaybookRow = { id: string; version: number; hash: string; approval_ref: string; loaded_at: string };
export type GapRow = {
  playbook_id: string; subject_kind: string; subject_ref: string; roadmap_item: string | null;
  step_id: string; step_name: string; when_at: string; status: string;
};
export type ChangeRequestRow = { id: number; kind: string; target_ids: string[]; what: string; status: string; created_at: string };
export type ProofView = { playbooks: PlaybookRow[]; gaps: GapRow[]; requests: ChangeRequestRow[] };
