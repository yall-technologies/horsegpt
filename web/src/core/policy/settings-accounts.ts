// horsegpt.system_settings keys of the accounts, plans, invites and thinking-ahead apps. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const ACCOUNTS_SETTINGS = {
  proactive_care_days: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 90 },
  proactive_overdue_days: { table: S, kind: "integer", owner: "proactive-ai", min: 0, max: 365 },
  proactive_coggins_days: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 180 },
  proactive_show_days: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 120 },
  proactive_deadline_days: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 90 },
  proactive_win_days: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 90 },
  proactive_missing_min: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 8 },
  proactive_snooze_days: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 60 },
  proactive_cards_max: { table: S, kind: "integer", owner: "proactive-ai", min: 1, max: 50 },
  proactive_refresh_minutes: { table: S, kind: "integer", owner: "proactive-ai", min: 0, max: 1440 },
  earn_questions_rating: { table: S, kind: "integer", owner: "plans-billing", min: 0, max: 20 },
  earn_questions_fact: { table: S, kind: "integer", owner: "plans-billing", min: 0, max: 20 },
  earn_questions_per_day: { table: S, kind: "integer", owner: "plans-billing", min: 0, max: 200 },
  earn_questions_hold_max: { table: S, kind: "integer", owner: "plans-billing", min: 0, max: 1000 },
  parent_asks_per_day: { table: S, kind: "integer", owner: "accounts-signin", min: 1, max: 20 },
  parent_links_max: { table: S, kind: "integer", owner: "accounts-signin", min: 1, max: 10 },
  parent_links_staff_check: { table: S, kind: "boolean", owner: "accounts-signin" },
  invite_disclosure: { table: S, kind: "text", owner: "invites-affiliates", maxLength: 200 },
  invite_posts: { table: S, kind: "json", owner: "invites-affiliates" },
  cash_request_max_cents: { table: S, kind: "integer", owner: "plans-billing", min: 100, max: 10_000_000 },
  cash_requests_a_day: { table: S, kind: "integer", owner: "plans-billing", min: 1, max: 500 },
  cash_split_people: { table: S, kind: "integer", owner: "plans-billing", min: 1, max: 100 },
  cash_request_days: { table: S, kind: "integer", owner: "plans-billing", min: 1, max: 365 },
  cash_remind_hours: { table: S, kind: "integer", owner: "plans-billing", min: 1, max: 720 },
  cash_note_letters: { table: S, kind: "integer", owner: "plans-billing", min: 20, max: 280 },
  cash_send_max_cents: { table: S, kind: "integer", owner: "plans-billing", min: 100, max: 10_000_000 },
  cash_send_day_max_cents: { table: S, kind: "integer", owner: "plans-billing", min: 100, max: 10_000_000 },
  cash_send_age: { table: S, kind: "integer", owner: "plans-billing", min: 13, max: 18 },
  cash_notice: { table: S, kind: "text", owner: "plans-billing", maxLength: 400 },
} as const satisfies Record<string, PolicySpec>;
