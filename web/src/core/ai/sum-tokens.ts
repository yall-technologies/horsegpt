// One answer can take two passes; what it used is counted once, together.
type Tokens = { inputTokens?: number; outputTokens?: number };
export const sumTokens = (parts: readonly (Tokens | undefined)[]) => ({
  inputTokens: parts.reduce((n, p) => n + (p?.inputTokens ?? 0), 0),
  outputTokens: parts.reduce((n, p) => n + (p?.outputTokens ?? 0), 0),
});
