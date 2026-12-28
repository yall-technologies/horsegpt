// The App Store's own settings: pins, apps members make, and reviews. Bounds match change files 20261228010000 to 010200; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const APP_STORE_SETTINGS = {
  app_pins_max: { table: S, kind: "integer", owner: "app-store", min: 1, max: 40 },
  app_recent_max: { table: S, kind: "integer", owner: "app-store", min: 0, max: 40 },
  mini_apps_max: { table: S, kind: "integer", owner: "app-store", min: 1, max: 1000 },
  mini_app_blocks_max: { table: S, kind: "integer", owner: "app-store", min: 1, max: 200 },
  mini_app_entries_max: { table: S, kind: "integer", owner: "app-store", min: 1, max: 100_000 },
  mini_app_ai_per_day: { table: S, kind: "integer", owner: "app-store", min: 0, max: 1000 },
  app_reviews_per_day: { table: S, kind: "integer", owner: "app-store", min: 1, max: 1000 },
  app_reviews_shown: { table: S, kind: "integer", owner: "app-store", min: 1, max: 100 },
} as const satisfies Record<string, PolicySpec>;
