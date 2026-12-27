// FarmFund's horsegpt.system_settings keys. Bounds match each row's min/max (change file 20261227040000); the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;
const O = "farm-funding" as const;

export const FARMFUND_SETTINGS = {
  farmfund_remind_days: { table: S, kind: "integer", owner: O, min: 1, max: 120 },
  farmfund_loan_remind_days: { table: S, kind: "integer", owner: O, min: 1, max: 60 },
  farmfund_loss_kinds: { table: S, kind: "text", owner: O, maxLength: 2000 },
  farmfund_loss_causes: { table: S, kind: "text", owner: O, maxLength: 2000 },
  farmfund_losses_max: { table: S, kind: "integer", owner: O, min: 10, max: 100000 },
  farmfund_photos_max: { table: S, kind: "integer", owner: O, min: 1, max: 100 },
  farmfund_applications_max: { table: S, kind: "integer", owner: O, min: 5, max: 5000 },
  farmfund_papers_max: { table: S, kind: "integer", owner: O, min: 10, max: 1000 },
  farmfund_loans_max: { table: S, kind: "integer", owner: O, min: 5, max: 5000 },
  farmfund_stale_days: { table: S, kind: "integer", owner: O, min: 30, max: 1095 },
  farmfund_advice_note: { table: S, kind: "text", owner: O, maxLength: 600 },
} as const satisfies Record<string, PolicySpec>;
