export type PlaybookRow = {
  playbook_id: string; version: number; hash: string; approval_ref: string; sync_no: number;
};
export type GapRow = {
  run_id: string; playbook_id: string; subject_kind: string; subject_ref: string;
  roadmap_item: string | null; step_id: string; step_name: string; when_at: string; status: string;
};
export type ProofRunRow = {
  id: string; playbook_id: string; subject_kind: string; subject_ref: string;
  roadmap_item: string | null; status: string;
};
export type EditRow = {
  id: string; edit_id: string; feature_id: string; reason: string; message_ref: string;
  roadmap_item: string | null; created_at: string;
};
export type BuilderRunRow = {
  id: string; roadmap_item: string; playbook_id: string; branch: string; status: string; claimed_at: string;
};
