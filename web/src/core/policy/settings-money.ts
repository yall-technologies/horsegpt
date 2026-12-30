// The Money app's settings (20261226211000). Read by settings.ts.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const MONEY_SETTINGS = {
  money_list_shown: { table: S, kind: "integer", owner: "money", min: 20, max: 1000 },
  money_bill_ahead_days: { table: S, kind: "integer", owner: "money", min: 1, max: 365 },
  money_bill_remind_days: { table: S, kind: "integer", owner: "money", min: 0, max: 30 },
  money_forecast_days: { table: S, kind: "integer", owner: "money", min: 7, max: 730 },
  money_budget_near_percent: { table: S, kind: "integer", owner: "money", min: 50, max: 100 },
  money_duplicate_days: { table: S, kind: "integer", owner: "money", min: 0, max: 60 },
  money_client_terms_days: { table: S, kind: "integer", owner: "money", min: 0, max: 180 },
  money_1099_dollars: { table: S, kind: "integer", owner: "money", min: 0, max: 100_000 },
  money_policy_remind_days: { table: S, kind: "integer", owner: "money", min: 1, max: 365 },
  money_viewers_max: { table: S, kind: "integer", owner: "money", min: 0, max: 200 },
  money_view_code_days: { table: S, kind: "integer", owner: "money", min: 1, max: 90 },
  money_receipt_reads_day: { table: S, kind: "integer", owner: "money", min: 0, max: 1000 },
  money_categories_max: { table: S, kind: "integer", owner: "money", min: 0, max: 500 },
  money_invoice_link_days: { table: S, kind: "integer", owner: "money", min: 1, max: 365 },
  money_mileage_rates: { table: S, kind: "text", owner: "money", maxLength: 2000 },
  money_tax_note: { table: S, kind: "text", owner: "money", maxLength: 500 },
  money_income_lines: { table: S, kind: "text", owner: "money", maxLength: 2000 },
  money_expense_lines: { table: S, kind: "text", owner: "money", maxLength: 4000 },
} as const satisfies Record<string, PolicySpec>;
