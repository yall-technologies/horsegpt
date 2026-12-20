export type AskRow = {
  id: string; ask_no: string; raw_text: string; status: string; created_at: string;
  decline_reason: string | null; duplicate_of: string | null;
  roadmap_item: string | null; pr_url: string | null; proof_run_id: string | null;
  feature_id: string | null; message_ref: string | null;
};
export type SwitchRow = { key: string; enabled: boolean; description: string };
export type RuleRow = { key: string; value: string; label: string | null; description: string | null };

export const ROADMAP_STATUSES = [
  "IDEA_BACKLOG",
  "APPROVED_FOR_BUILD",
  "ACTIVE_BRANCH",
  "GATE_VERIFIED",
  "DONE_LIVE",
  "PARKED",
] as const;

export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number];

export type RoadmapItemRow = {
  id: string;
  item_id: string;
  kind: "epic" | "story";
  parent_id: string | null;
  sequence_order: number;
  pillar: string;
  title: string;
  spec: string;
  source_citation: string;
  status: RoadmapStatus;
  schema_migrated: boolean;
  ui_wired: boolean;
  e2e_tested: boolean;
  gate_sh_passed: boolean;
  prod_sha_verified: boolean;
  live_commit_sha: string | null;
  updated_at: string;
};
