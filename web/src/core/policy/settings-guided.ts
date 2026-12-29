import type { PolicySpec } from "./types";

const S = "system_settings" as const;

// The guided flow for small AIs, and the word lists that tell a question from an order (change file 20261229040000).
export const GUIDED_SETTINGS = {
  chat_guided_flow: { table: S, kind: "boolean", owner: "chat-ai" },
  chat_guided_choices: { table: S, kind: "integer", owner: "chat-ai", min: 6, max: 20 },
  chat_guided_reply_tokens: { table: S, kind: "integer", owner: "chat-ai", min: 5, max: 500 },
  chat_guided_seconds: { table: S, kind: "integer", owner: "chat-ai", min: 5, max: 60 },
  chat_guided_instruction: { table: S, kind: "text", owner: "chat-ai", maxLength: 2000 },
  chat_guided_unknown: { table: S, kind: "text", owner: "chat-ai", maxLength: 400 },
  chat_question_starts: { table: S, kind: "text", owner: "chat-ai", maxLength: 3000 },
  chat_order_starts: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_order_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 1000 },
  chat_hello_words: { table: S, kind: "text", owner: "chat-ai", maxLength: 500 },
} as const satisfies Record<string, PolicySpec>;
