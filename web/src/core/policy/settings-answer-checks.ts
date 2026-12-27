// The settings of the checks on AI answers.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const ANSWER_CHECK_SETTINGS = {
  chat_check_lookup: { table: S, kind: "boolean", owner: "chat-ai" },
  chat_check_sources: { table: S, kind: "boolean", owner: "chat-ai" },
  chat_check_review: { table: S, kind: "boolean", owner: "chat-ai" },
  chat_check_review_thinks: { table: S, kind: "boolean", owner: "chat-ai" },
  chat_check_least_seconds: { table: S, kind: "integer", owner: "chat-ai", min: 5, max: 90 },
  chat_check_smallest_number: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 1000 },
  chat_check_percent_numbers: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 500 },
  chat_check_near_words: { table: S, kind: "integer", owner: "chat-ai", min: 2, max: 60 },
  chat_check_rewrite_percent: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 100 },
  chat_check_promise_chars: { table: S, kind: "integer", owner: "chat-ai", min: 20, max: 1000 },
  chat_check_promise_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 2000 },
  chat_check_named_max: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 50 },
  chat_check_plain_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 4000 },
  chat_check_parent_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_check_skip_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_check_not_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 400 },
  chat_check_review_seconds: { table: S, kind: "integer", owner: "chat-ai", min: 5, max: 90 },
  chat_check_review_tokens: { table: S, kind: "integer", owner: "chat-ai", min: 500, max: 10000 },
  chat_check_remark_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_check_rule_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_care_units: { table: S, kind: "text", owner: "chat-ai", maxLength: 400 },
  chat_care_dose_units: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_care_index_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 400 },
  chat_care_fine_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 400 },
  chat_care_keep_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_care_right_away: { table: S, kind: "text", owner: "chat-ai", maxLength: 2000 },
  chat_care_topics: { table: S, kind: "text", owner: "chat-ai", maxLength: 4000 },
  chat_check_dose_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_check_keep_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
} as const satisfies Record<string, PolicySpec>;
