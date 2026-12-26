// horsegpt.system_settings keys of the Racing app. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const RACING_SETTINGS = {
  race_points_win: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 1000 },
  race_points_place: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 1000 },
  race_points_show: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 1000 },
  race_points_exacta: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 1000 },
  race_points_longshot: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 1000 },
  race_longshot_share: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 50 },
  race_longshot_least: { table: S, kind: "integer", owner: "racing-fan", min: 2, max: 1000 },
  race_best_times: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 5 },
  race_lock_minutes: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 60 },
  race_picks_hidden: { table: S, kind: "boolean", owner: "racing-fan" },
  race_confirms_needed: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 20 },
  race_cards_per_day: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 1000 },
  race_board_shown: { table: S, kind: "integer", owner: "racing-fan", min: 10, max: 500 },
  race_legend_days: { table: S, kind: "integer", owner: "racing-fan", min: 7, max: 365 },
  race_experts_days: { table: S, kind: "integer", owner: "racing-fan", min: 7, max: 3650 },
  race_experts_least: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 1000 },
  race_saver_days: { table: S, kind: "integer", owner: "racing-fan", min: 2, max: 365 },
  race_savers_max: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 10 },
  race_levels: { table: S, kind: "text", owner: "racing-fan", maxLength: 1000 },
  race_badges: { table: S, kind: "text", owner: "racing-fan", maxLength: 2000 },
  race_soon_minutes: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 120 },
  race_tell_batch: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 5000 },
  race_blocked_sites: { table: S, kind: "text", owner: "racing-fan", maxLength: 2000 },
  race_show_lock_hour: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 23 },
  race_show_days: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 365 },
  race_survive_place: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 10 },
  race_leagues_max: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 200 },
  fantasy_first_points: { table: S, kind: "integer", owner: "racing-fan", min: 1, max: 100 },
  judge_points_max: { table: S, kind: "integer", owner: "racing-fan", min: 0, max: 100 },
  judge_points_step: { table: S, kind: "number", owner: "racing-fan", min: 0.1, max: 100 },
} as const satisfies Record<string, PolicySpec>;
