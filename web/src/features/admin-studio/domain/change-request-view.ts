export const CHANGE_TYPES = ["add", "remove", "reorder", "rescope"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export type RoadmapChangeRequestRow = {
  id: string;
  change_type: ChangeType;
  item_id: string;
  rationale: string;
  pr_link: string | null;
  requested_by: string | null;
  approval_status: "proposed" | "accepted" | "rejected";
  approved_by: string | null;
  approved_at: string | null;
  inspector_verdict: string | null;
  merge_commit: string | null;
  lesson_ref: string | null;
  created_at: string;
  updated_at: string;
};

export type RcStep = { id: "RC-1" | "RC-2" | "RC-3" | "RC-4" | "RC-5" | "RC-6"; done: boolean };

export function rcSteps(row: RoadmapChangeRequestRow): RcStep[] {
  return [
    { id: "RC-1", done: Boolean(row.id && row.rationale) },
    { id: "RC-2", done: Boolean(row.pr_link) },
    { id: "RC-3", done: Boolean(row.inspector_verdict) },
    { id: "RC-4", done: row.approval_status === "accepted" || row.approval_status === "rejected" },
    { id: "RC-5", done: Boolean(row.merge_commit) },
    { id: "RC-6", done: Boolean(row.lesson_ref) },
  ];
}
