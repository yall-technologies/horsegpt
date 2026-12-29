import type { PolicySpec } from "./types";

const S = "system_settings" as const;

// What the AI should reach, shown beside the real numbers on Admin, AI & Cost (change file 20261226169960).
export const AI_TARGET_SETTINGS = {
  ai_target_on_screen_seconds: { table: S, kind: "number", owner: "admin-support", min: 0.1, max: 120 },
  ai_target_first_word_seconds: { table: S, kind: "number", owner: "admin-support", min: 0.1, max: 120 },
  ai_target_first_word_slow_seconds: { table: S, kind: "number", owner: "admin-support", min: 0.1, max: 120 },
  ai_target_answer_seconds: { table: S, kind: "number", owner: "admin-support", min: 0.5, max: 600 },
  ai_target_tokens_per_second: { table: S, kind: "number", owner: "admin-support", min: 1, max: 10_000 },
  ai_target_chat_wrong: { table: S, kind: "integer", owner: "admin-support", min: 0, max: 1000 },
  ai_target_paper_wrong: { table: S, kind: "integer", owner: "admin-support", min: 0, max: 1000 },
} as const satisfies Record<string, PolicySpec>;
