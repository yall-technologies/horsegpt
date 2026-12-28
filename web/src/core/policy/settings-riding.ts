// horsegpt.system_settings keys of Riding and Training (change file 20261226215000). Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const RIDING_SETTINGS = {
  ride_checkin_max_people: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 10 },
  ride_checkin_max_hours: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 168 },
  ride_checkin_usual_min: { table: S, kind: "integer", owner: "riding-training", min: 5, max: 1440 },
  ride_still_alert_seconds: { table: S, kind: "integer", owner: "riding-training", min: 10, max: 600 },
  ride_help_countdown_seconds: { table: S, kind: "integer", owner: "riding-training", min: 5, max: 120 },
  ride_ping_seconds: { table: S, kind: "integer", owner: "riding-training", min: 10, max: 600 },
  ride_live_link_hours: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 72 },
  ride_gps_good_m: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 50 },
  ride_gps_poor_m: { table: S, kind: "integer", owner: "riding-training", min: 5, max: 200 },
  ride_gps_ignore_m: { table: S, kind: "integer", owner: "riding-training", min: 10, max: 500 },
  ride_marker_samples: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 60 },
  ride_stop_ask_seconds: { table: S, kind: "integer", owner: "riding-training", min: 15, max: 1800 },
  ride_split_pause_minutes: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 120 },
  ride_place_radius_m: { table: S, kind: "integer", owner: "riding-training", min: 10, max: 1000 },
  ride_saver_seconds: { table: S, kind: "integer", owner: "riding-training", min: 2, max: 25 },
  ride_rest_days_week: { table: S, kind: "integer", owner: "riding-training", min: 0, max: 7 },
  ride_legend_days: { table: S, kind: "integer", owner: "riding-training", min: 7, max: 365 },
  ride_outlier_mph: { table: S, kind: "integer", owner: "riding-training", min: 10, max: 80 },
  ride_trail_report_days: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 365 },
  ride_off_route_m: { table: S, kind: "integer", owner: "riding-training", min: 5, max: 500 },
  ride_points_each: { table: S, kind: "integer", owner: "riding-training", min: 0, max: 1000 },
  ride_shoe_miles: { table: S, kind: "integer", owner: "riding-training", min: 0, max: 5000 },
  ride_lists_per_member: { table: S, kind: "integer", owner: "riding-training", min: 10, max: 5000 },
  ride_challenge_people_max: { table: S, kind: "integer", owner: "riding-training", min: 2, max: 5000 },
  ride_default_visibility: { table: S, kind: "text", owner: "riding-training", maxLength: 7 },
  goals_max: { table: S, kind: "integer", owner: "riding-training", min: 1, max: 5000 },
} as const satisfies Record<string, PolicySpec>;
