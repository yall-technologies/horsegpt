// horsegpt.plans columns: per-plan AI limits and storage, edited on /admin/plans (admin_set_plan_limits).
import type { PolicySpec } from "./types";

const P = "plans" as const;
const I = "integer" as const;
const OWNER = "plans-billing";

export const PLAN_LIMITS = {
  daily_cap: { table: P, kind: I, owner: OWNER, min: 0 },
  photo_pdf_per_day: { table: P, kind: I, owner: OWNER, min: 0 },
  deep_per_day: { table: P, kind: I, owner: OWNER, min: 0 },
  paper_reads_per_day: { table: P, kind: I, owner: OWNER, min: 0 },
  research_per_month: { table: P, kind: I, owner: OWNER, min: 0 },
  model_choice: { table: P, kind: "boolean", owner: OWNER },
  priority: { table: P, kind: "text", owner: OWNER },
  storage_gb: { table: P, kind: I, owner: OWNER, min: 0, max: 1_000_000 },
} as const satisfies Record<string, PolicySpec>;
