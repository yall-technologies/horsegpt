// horsegpt.system_settings keys of the directory and HorsePages. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const DIRECTORY_SETTINGS = {
  page_addresses_per_day: { table: S, kind: "integer", owner: "horsepages", min: 1, max: 200 },
  page_addresses_kept: { table: S, kind: "integer", owner: "horsepages", min: 1, max: 100 },
  page_address_words: { table: S, kind: "text", owner: "horsepages", maxLength: 4000 },
} as const satisfies Record<string, PolicySpec>;
