// StableCover's horsegpt.system_settings keys. Bounds match each row's min/max (change file 20261227010000); the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;
const O = "insurance" as const;

export const INSURANCE_SETTINGS = {
  insurance_kinds: { table: S, kind: "text", owner: O, maxLength: 4000 },
  insurance_covers: { table: S, kind: "text", owner: O, maxLength: 4000 },
  insurance_carriers: { table: S, kind: "text", owner: O, maxLength: 8000 },
  insurance_notice_hours: { table: S, kind: "integer", owner: O, min: 1, max: 720 },
  insurance_clock_kinds: { table: S, kind: "text", owner: O, maxLength: 500 },
  insurance_clock_words: { table: S, kind: "text", owner: O, maxLength: 2000 },
  insurance_clock_back_days: { table: S, kind: "integer", owner: O, min: 0, max: 90 },
  insurance_clock_remind_hours: { table: S, kind: "integer", owner: O, min: 1, max: 72 },
  insurance_packet_back_days: { table: S, kind: "integer", owner: O, min: 1, max: 3650 },
  insurance_packet_items_max: { table: S, kind: "integer", owner: O, min: 1, max: 300 },
  insurance_packet_link_days: { table: S, kind: "integer", owner: O, min: 1, max: 90 },
  insurance_value_min_sales: { table: S, kind: "integer", owner: O, min: 3, max: 100 },
  insurance_value_years: { table: S, kind: "integer", owner: O, min: 1, max: 20 },
  insurance_value_gap_percent: { table: S, kind: "integer", owner: O, min: 5, max: 90 },
  insurance_quotes_per_day: { table: S, kind: "integer", owner: O, min: 0, max: 200 },
  insurance_agent_tells_per_day: { table: S, kind: "integer", owner: O, min: 0, max: 200 },
  insurance_paper_reads_day: { table: S, kind: "integer", owner: O, min: 0, max: 1000 },
  insurance_advice_note: { table: S, kind: "text", owner: O, maxLength: 600 },
} as const satisfies Record<string, PolicySpec>;
