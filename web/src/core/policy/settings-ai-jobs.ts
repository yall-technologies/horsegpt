import type { PolicySpec } from "./types";

const S = "system_settings" as const;

// Which AI may do each kind of job, and the model names of the built-in cloud accounts (change file 20261226155500).
export const AI_JOB_SETTINGS = {
  ai_use_chat: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  ai_use_search: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  ai_use_papers: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  ai_use_facts: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  ai_use_photos: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  ai_use_ads: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  ai_use_embed: { table: S, kind: "text", owner: "admin-support", maxLength: 20 },
  // How long to wait for an AI before the next one is asked (change file 20261226169920). A model can have its own wait.
  ai_first_word_seconds: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 60 },
  ai_whole_reply_seconds: { table: S, kind: "integer", owner: "admin-support", min: 5, max: 110 },
  ai_paper_reply_seconds: { table: S, kind: "integer", owner: "admin-support", min: 5, max: 110 },
  ai_chat_answer_seconds: { table: S, kind: "integer", owner: "admin-support", min: 20, max: 110 },
  ai_own_hosts: { table: S, kind: "text", owner: "admin-support", maxLength: 500 },
  ai_own_models: { table: S, kind: "text", owner: "admin-support", maxLength: 1000 },
  ai_builtin_model_fast: { table: S, kind: "text", owner: "admin-support", maxLength: 120 },
  ai_builtin_model_tools: { table: S, kind: "text", owner: "admin-support", maxLength: 120 },
  ai_builtin_model_deep: { table: S, kind: "text", owner: "admin-support", maxLength: 120 },
  ai_builtin_model_vision: { table: S, kind: "text", owner: "admin-support", maxLength: 120 },
} as const satisfies Record<string, PolicySpec>;
