import type { PolicySpec } from "./types";

const S = "system_settings" as const;
const USE = { table: S, kind: "text", owner: "admin-support", maxLength: 20 } as const;
const MODEL = { table: S, kind: "text", owner: "admin-support", maxLength: 120 } as const;

// Which AI may do each kind of job, and the model names of the built-in cloud accounts (change file 20261226155500).
export const AI_JOB_SETTINGS = {
  ai_use_chat: USE,
  ai_use_search: USE,
  ai_use_papers: USE,
  ai_use_facts: USE,
  ai_use_photos: USE,
  ai_use_ads: USE,
  ai_builtin_model_fast: MODEL,
  ai_builtin_model_tools: MODEL,
  ai_builtin_model_deep: MODEL,
  ai_builtin_model_vision: MODEL,
} as const satisfies Record<string, PolicySpec>;
