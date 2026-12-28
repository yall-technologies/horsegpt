// horsegpt.system_settings keys of Producer Office. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const PRODUCER_SETTINGS = {
  producer_draw_gap: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 50 },
  producer_run_seconds: { table: S, kind: "integer", owner: "producer-office", min: 5, max: 3600 },
  producer_drag_every: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 500 },
  producer_drag_minutes: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 120 },
  producer_buddy_max: { table: S, kind: "integer", owner: "producer-office", min: 2, max: 20 },
  producer_short_go_top: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 200 },
  producer_on_deck: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 50 },
  producer_announcer_runs: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 50 },
  producer_board_seconds: { table: S, kind: "integer", owner: "producer-office", min: 3, max: 300 },
  producer_board_places: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 30 },
  producer_penalty_seconds: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 60 },
  producer_tax_dollars: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 1000000 },
  producer_unclaimed_days: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 3650 },
  producer_blasts_per_day: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 200 },
  producer_thanks_days: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 90 },
  producer_series_best: { table: S, kind: "integer", owner: "producer-office", min: 1, max: 200 },
  producer_scratch_reasons: { table: S, kind: "text", owner: "producer-office", maxLength: 600 },
  producer_award_types: { table: S, kind: "text", owner: "producer-office", maxLength: 600 },
  producer_slot_kinds: { table: S, kind: "text", owner: "producer-office", maxLength: 600 },
  producer_flyer_office_line: { table: S, kind: "text", owner: "producer-office", maxLength: 200 },
  producer_rights_statement: { table: S, kind: "text", owner: "producer-office", maxLength: 1000 },
} as const satisfies Record<string, PolicySpec>;
