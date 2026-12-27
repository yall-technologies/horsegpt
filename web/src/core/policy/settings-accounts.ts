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
} as const satisfies Record<string, PolicySpec>;
