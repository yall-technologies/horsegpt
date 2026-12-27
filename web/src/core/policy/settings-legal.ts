// DealPapers' horsegpt.system_settings keys. Bounds match each row's min/max (change file 20261227050000); the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;
const O = "legal-papers" as const;

export const LEGAL_SETTINGS = {
  papers_advice_note: { table: S, kind: "text", owner: O, maxLength: 600 },
  papers_draft_note: { table: S, kind: "text", owner: O, maxLength: 300 },
  papers_new_per_day: { table: S, kind: "integer", owner: O, min: 1, max: 1000 },
  papers_sends_per_day: { table: S, kind: "integer", owner: O, min: 1, max: 500 },
  papers_remind_days: { table: S, kind: "integer", owner: O, min: 0, max: 365 },
} as const satisfies Record<string, PolicySpec>;
