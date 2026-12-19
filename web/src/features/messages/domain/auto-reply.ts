// A message the page sent on its own (BarnLine B-062, B-063): a keyword reply, the away message, or the AI assistant.
export type AutoKind = "keyword" | "away" | "assistant";
export const AUTO_LABEL: Record<AutoKind, string> = { keyword: "Automatic reply", away: "Away message", assistant: "AI answer from the page" };

export function readAuto(card: unknown): AutoKind | null {
  if (!card || typeof card !== "object") return null;
  const c = card as Record<string, unknown>;
  return c.kind === "auto" && (c.by === "keyword" || c.by === "away" || c.by === "assistant") ? c.by : null;
}
