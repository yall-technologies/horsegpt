import type { PolicySpec } from "./types";

const S = "system_settings" as const;

// Reports, the second look, the scam check, muting and refunds (change files 20261226110000 to 20261226150000).
export const SAFETY_SETTINGS = {
  report_answer_hours: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 720 },
  second_look_hours: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 720 },
  scam_copied_ad_letters: { table: S, kind: "integer", owner: "admin-support", min: 20, max: 2000 },
  scam_copied_name_letters: { table: S, kind: "integer", owner: "admin-support", min: 2, max: 40 },
  scam_chat_messages: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 500 },
  reports_list_rows: { table: S, kind: "integer", owner: "admin-support", min: 50, max: 2000 },
  member_reports_rows: { table: S, kind: "integer", owner: "admin-support", min: 10, max: 500 },
  mute_list_rows: { table: S, kind: "integer", owner: "trust-safety", min: 50, max: 2000 },
  hidden_items_rows: { table: S, kind: "integer", owner: "trust-safety", min: 20, max: 1000 },
  second_looks_rows: { table: S, kind: "integer", owner: "admin-support", min: 50, max: 2000 },
  failed_notices_rows: { table: S, kind: "integer", owner: "plans-billing", min: 10, max: 500 },
  stripe_answer_seconds: { table: S, kind: "integer", owner: "plans-billing", min: 2, max: 25 },
  stripe_tries: { table: S, kind: "integer", owner: "plans-billing", min: 1, max: 5 },
  stripe_retry_pause_ms: { table: S, kind: "integer", owner: "plans-billing", min: 0, max: 5000 },
  member_payments_rows: { table: S, kind: "integer", owner: "admin-support", min: 20, max: 1000 },
  gift_wall_rows: { table: S, kind: "integer", owner: "plans-billing", min: 20, max: 2000 },
} as const satisfies Record<string, PolicySpec>;
