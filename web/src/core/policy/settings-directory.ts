// horsegpt.system_settings keys of the directory and HorsePages. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const DIRECTORY_SETTINGS = {
  page_addresses_per_day: { table: S, kind: "integer", owner: "horsepages", min: 1, max: 200 },
  page_addresses_kept: { table: S, kind: "integer", owner: "horsepages", min: 1, max: 100 },
  directory_radius_miles: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 500 },
  business_tags_max: { table: S, kind: "integer", owner: "directory-services", min: 0, max: 50 },
  business_photos_max: { table: S, kind: "integer", owner: "directory-services", min: 0, max: 500 },
  business_services_max: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 500 },
  business_places_max: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 200 },
  business_deals_max: { table: S, kind: "integer", owner: "directory-services", min: 0, max: 50 },
  business_credentials_max: { table: S, kind: "integer", owner: "directory-services", min: 0, max: 200 },
  credential_warn_days: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 365 },
  route_days_max: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 366 },
  business_edits_per_day: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 500 },
  asks_per_day: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 200 },
  ask_pros_max: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 50 },
  ask_days_open: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 365 },
  ask_photos_max: { table: S, kind: "integer", owner: "directory-services", min: 0, max: 30 },
  ask_reach_miles: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 1000 },
  quote_days: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 365 },
  quote_lines_max: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 200 },
  reply_badge_days: { table: S, kind: "integer", owner: "directory-services", min: 7, max: 730 },
  reply_badge_min: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 100 },
  reply_badge_hour_minutes: { table: S, kind: "integer", owner: "directory-services", min: 5, max: 1440 },
  reply_badge_hours_minutes: { table: S, kind: "integer", owner: "directory-services", min: 10, max: 2880 },
  reply_badge_day_minutes: { table: S, kind: "integer", owner: "directory-services", min: 60, max: 10080 },
  business_reviews_per_day: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 200 },
  review_photos_max: { table: S, kind: "integer", owner: "directory-services", min: 0, max: 20 },
  pro_wants_per_day: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 100 },
  fave_min_votes: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 1000 },
  business_visits_per_day: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 5000 },
  business_clients_max: { table: S, kind: "integer", owner: "directory-services", min: 10, max: 50000 },
  booking_wait_tell: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 50 },
  search_alerts_max: { table: S, kind: "integer", owner: "directory-services", min: 1, max: 200 },
} as const satisfies Record<string, PolicySpec>;
