// CounterTop, the feed and tack store: its numbers and lists. The values are rows an admin changes.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const COUNTER_SETTINGS = {
  store_terms_days: { table: S, kind: "integer", owner: "feed-tack-store", min: 0, max: 120 },
  store_accounts_max: { table: S, kind: "integer", owner: "feed-tack-store", min: 1, max: 100_000 },
  store_places_max: { table: S, kind: "integer", owner: "feed-tack-store", min: 1, max: 200 },
  store_zones_max: { table: S, kind: "integer", owner: "feed-tack-store", min: 1, max: 200 },
  store_stops_max: { table: S, kind: "integer", owner: "feed-tack-store", min: 1, max: 500 },
  store_repeats_max: { table: S, kind: "integer", owner: "feed-tack-store", min: 1, max: 200 },
  store_product_kinds: { table: S, kind: "text", owner: "feed-tack-store", maxLength: 2000 },
  store_exempt_reasons: { table: S, kind: "text", owner: "feed-tack-store", maxLength: 2000 },
  store_zone_names: { table: S, kind: "text", owner: "feed-tack-store", maxLength: 1000 },
  store_tax_note: { table: S, kind: "text", owner: "feed-tack-store", maxLength: 500 },
} as const satisfies Record<string, PolicySpec>;
