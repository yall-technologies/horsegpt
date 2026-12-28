// horsegpt.system_settings keys of the cattle and stock app and of brands. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const CATTLE_SETTINGS = {
  stock_max_runs: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 100 },
  stock_rest_after_days: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 30 },
  stock_near_percent: { table: S, kind: "integer", owner: "cattle-stock", min: 10, max: 100 },
  stock_care_soon_days: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 120 },
  stock_births_soon_days: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 120 },
  stock_event_days: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 365 },
  stock_batch_max: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 10000 },
  stock_import_max: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 5000 },
  stock_own_list_max: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 500 },
  stock_herds_max: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 5000 },
  stock_sheet_reads_per_day: { table: S, kind: "integer", owner: "cattle-stock", min: 0, max: 500 },
  stock_target_weight: { table: S, kind: "integer", owner: "cattle-stock", min: 1, max: 4000 },
  brand_renew_notice_days: { table: S, kind: "integer", owner: "brandbook", min: 1, max: 365 },
  stock_kinds: { table: S, kind: "text", owner: "cattle-stock", maxLength: 2000 },
  stock_uses: { table: S, kind: "text", owner: "cattle-stock", maxLength: 2000 },
  stock_statuses: { table: S, kind: "text", owner: "cattle-stock", maxLength: 2000 },
  stock_sexes: { table: S, kind: "text", owner: "cattle-stock", maxLength: 2000 },
  stock_care_kinds: { table: S, kind: "text", owner: "cattle-stock", maxLength: 2000 },
  stock_cost_kinds: { table: S, kind: "text", owner: "cattle-stock", maxLength: 2000 },
  stock_gestation_days: { table: S, kind: "text", owner: "cattle-stock", maxLength: 1000 },
  brand_reasons: { table: S, kind: "text", owner: "brandbook", maxLength: 1000 },
  brand_places: { table: S, kind: "text", owner: "brandbook", maxLength: 1000 },
  brand_state_offices: { table: S, kind: "text", owner: "brandbook", maxLength: 4000 },
} as const satisfies Record<string, PolicySpec>;
