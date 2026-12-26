// What Admin set for riding, as a screen needs it: every number, and which parts are on. Loaded by data/load-rules.ts.
export const RULE_KEYS = {
  checkinMaxPeople: "ride_checkin_max_people",
  checkinMaxHours: "ride_checkin_max_hours",
  checkinUsualMin: "ride_checkin_usual_min",
  stillAlertSeconds: "ride_still_alert_seconds",
  helpCountdownSeconds: "ride_help_countdown_seconds",
  pingSeconds: "ride_ping_seconds",
  liveLinkHours: "ride_live_link_hours",
  gpsGoodM: "ride_gps_good_m",
  gpsPoorM: "ride_gps_poor_m",
  gpsIgnoreM: "ride_gps_ignore_m",
  markerSamples: "ride_marker_samples",
  stopAskSeconds: "ride_stop_ask_seconds",
  splitPauseMinutes: "ride_split_pause_minutes",
  placeRadiusM: "ride_place_radius_m",
  saverSeconds: "ride_saver_seconds",
  restDaysWeek: "ride_rest_days_week",
  legendDays: "ride_legend_days",
  outlierMph: "ride_outlier_mph",
  trailReportDays: "ride_trail_report_days",
  offRouteM: "ride_off_route_m",
  pointsEach: "ride_points_each",
  shoeMiles: "ride_shoe_miles",
  listsPerMember: "ride_lists_per_member",
  challengePeopleMax: "ride_challenge_people_max",
} as const;
export const SWITCH_KEYS = {
  tracking: "ride_tracking",
  voice: "ride_voice",
  autoAsk: "ride_auto_ask",
  allDay: "ride_all_day",
  markers: "ride_markers",
  sensors: "ride_sensors",
  liveLink: "ride_live_link",
  trailReports: "ride_trail_reports",
  badges: "ride_badges",
  social: "ride_social",
  challenges: "ride_challenges",
  files: "ride_files",
  sessions: "ride_sessions",
  summaries: "ride_summaries",
} as const;
export type RideNumbers = Record<keyof typeof RULE_KEYS, number>;
export type RideSwitches = Record<keyof typeof SWITCH_KEYS, boolean>;

export const VISIBILITY = ["public", "members", "team", "private"] as const;
export type Visibility = (typeof VISIBILITY)[number];
export const VISIBILITY_LABEL: Record<Visibility, string> = {
  public: "Everyone", members: "Members", team: "My horse's people", private: "Only me",
};
export const isVisibility = (v: unknown): v is Visibility => typeof v === "string" && (VISIBILITY as readonly string[]).includes(v);

/** A ride saved where nobody asked who sees it (the chat, a file, a plan) never goes further than the horse's people. */
export const unaskedVisibility = (choice: Visibility): Visibility => (choice === "private" ? "private" : "team");

export type RideRules = RideNumbers & { on: RideSwitches; visibility: Visibility };
