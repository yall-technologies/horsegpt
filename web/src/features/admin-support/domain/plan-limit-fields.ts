import type { PlanLimitKey } from "./plan-limit-row.ts";

// How each plan limit is shown and typed. Only labels and input kinds live here; every number lives in
// horsegpt.plans, and the database checks each value again (table checks + admin_set_plan_limits).
export type PlanLimitField = {
  key: PlanLimitKey; label: string; kind: "count" | "count-or-all" | "on-off" | "priority"; unit?: string; hint?: string;
};

export const PLAN_LIMIT_FIELDS: readonly PlanLimitField[] = [
  { key: "daily_cap", label: "Questions a day", kind: "count", unit: "a seat on Business" },
  { key: "photo_pdf_per_day", label: "Photo and PDF questions a day", kind: "count" },
  { key: "deep_per_day", label: "Deep answers a day", kind: "count-or-all", hint: "Leave empty to let every question use Deep." },
  { key: "paper_reads_per_day", label: "Papers read a day", kind: "count" },
  { key: "research_per_month", label: "Research reports a month", kind: "count" },
  { key: "model_choice", label: "Can pick the AI model", kind: "on-off" },
  { key: "priority", label: "Line priority when busy", kind: "priority" },
  { key: "storage_gb", label: "Storage", kind: "count", unit: "GB" },
];

export const PRIORITY_CHOICES = [
  { value: "none", label: "Normal" },
  { value: "busy", label: "Ahead when busy" },
  { value: "first", label: "Always first" },
] as const;
